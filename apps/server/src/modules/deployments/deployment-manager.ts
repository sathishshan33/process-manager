import type { DeployRequest, DeploymentDto } from '@process-manager/shared';
import { actionQueue } from '../../lib/async-queue.js';
import { safeChildEnv } from '../../lib/child-env.js';
import { parseCommand } from '../../lib/command.js';
import { decryptJson, newId } from '../../lib/crypto.js';
import { AppError, ValidationError, errorMessage } from '../../lib/errors.js';
import { events } from '../../lib/events.js';
import { logger } from '../../lib/logger.js';
import { validateLocalProjectDirectory } from '../../lib/paths.js';
import { runProcess } from '../../lib/supervisor.js';
import type { ProjectRow } from '../../db/schema.js';
import { config } from '../../config.js';
import { GitManager } from '../git/git-manager.js';
import { LogManager, cleanLogLine } from '../logs/log-manager.js';
import { ProcessManager } from '../processes/process-manager.js';
import { findProjectRow, saveDeploymentMetadata, setDesiredState } from '../projects/projects.repository.js';
import {
  finishDeployment,
  getDeployment,
  insertDeployment,
  markDeploymentRunning,
} from './deployments.repository.js';
import { toDeploymentDto } from '../../lib/format.js';

const MAX_STORED_DEPLOYMENT_LOGS = 2 * 1024 * 1024;

export class DeploymentManager {
  constructor(
    private readonly git: GitManager,
    private readonly processes: ProcessManager,
    private readonly logs: LogManager,
  ) {}

  async deploy(projectId: string, request: DeployRequest): Promise<DeploymentDto> {
    return actionQueue.run(async () => {
      const project = await findProjectRow(projectId);
      if (!project) throw new AppError('Project not found', { statusCode: 404, code: 'not_found' });

      let environment: Record<string, string>;
      try {
        environment = decryptJson(project.environmentVariables);
      } catch (error) {
        throw new AppError(errorMessage(error), { statusCode: 500, code: 'env_decryption_failed' });
      }
      const secrets = Object.values(environment);
      this.logs.configureProject(project.id, environment);

      const deploymentId = newId();
      await insertDeployment({
        id: deploymentId,
        projectId,
        branch: project.branch,
        trigger: project.sourceType === 'git' && request.commitHash ? 'rollback' : 'manual',
        options: {
          commitHash: request.commitHash ?? null,
          force: project.sourceType === 'git' ? (request.force ?? false) : false,
          installDependencies: request.installDependencies ?? project.installOnDeploy,
        },
      });
      await markDeploymentRunning(deploymentId);
      const start = new Date();
      const logParts: string[] = [];
      let truncated = false;
      let currentDeployment = await getDeployment(deploymentId);
      if (currentDeployment) {
        events.emit('deploymentChanged', toDeploymentDto(currentDeployment, project.name));
      }

      const append = async (
        stream: 'stdout' | 'stderr' | 'system',
        rawMessage: string,
      ): Promise<void> => {
        const message = cleanLogLine(rawMessage, secrets);
        if (!message) return;
        const timestamp = new Date();
        if (!truncated) {
          const estimated = logParts.reduce((sum, part) => sum + part.length, 0) + message.length;
          if (estimated > MAX_STORED_DEPLOYMENT_LOGS) {
            truncated = true;
            logParts.push('\n[deployment log truncated at 2 MiB]\n');
          } else {
            logParts.push(`[${timestamp.toISOString()}] [${stream}] ${message}\n`);
          }
        }
        events.emit('deploymentLog', {
          projectId,
          deploymentId,
          stream,
          message,
          timestamp: timestamp.toISOString(),
        });
      };

      const logStreamer = lineBuffer((stream, line) => {
        void append(stream, line);
      });

      try {
        await append('system', `Deployment ${deploymentId} started for ${project.name}.`);
        const directory = project.installDirectory;
        let commit: { hash: string | null; message: string | null };

        if (project.sourceType === 'local') {
          if (request.commitHash) {
            throw new ValidationError(
              'Local projects do not support deploying a Git commit. Update the folder contents directly.',
            );
          }
          await append('system', 'Step 1/8 — local project source selected…');
          await append('system', `Step 2/8 — validating local directory: ${directory}`);
          await validateLocalProjectDirectory(directory);
          await append(
            'system',
            'Step 3/8 — local folder: clone, fetch, and checkout are skipped.',
          );
          commit = { hash: null, message: null };
          if (await this.git.isRepository(directory)) {
            const localGit = await this.git.currentCommit(directory).catch(() => null);
            if (localGit) {
              commit = { hash: localGit.hash, message: localGit.message };
              await append(
                'system',
                `Local Git checkout detected at ${localGit.hash.slice(0, 8)} — ${localGit.message} (read-only metadata; not pulled).`,
              );
            }
          }
        } else {
          await append('system', 'Step 1/8 — checking repository…');
          await this.git.clone({
            repositoryUrl: project.repositoryUrl,
            branch: project.branch,
            installDirectory: directory,
            log: (stream, message) => {
              void append(stream, message);
            },
          });

          await append('system', 'Step 2/8 — fetching latest Git changes…');
          await append('system', 'Step 3/8 — checking out selected revision…');
          commit = await this.git.deployCheckout({
            directory,
            branch: project.branch,
            commitHash: request.commitHash,
            force: request.force,
            log: (stream, message) => {
              void append(stream, message);
            },
          });
        }

        const installDependencies = request.installDependencies ?? project.installOnDeploy;
        if (project.installCommand && installDependencies) {
          await append('system', `Step 4/8 — installing dependencies: ${project.installCommand}`);
          await this.runProjectCommand(project, project.installCommand, environment, logStreamer);
        } else {
          await append(
            'system',
            installDependencies
              ? 'Step 4/8 — no install command configured; skipped.'
              : 'Step 4/8 — dependency installation disabled for this deployment; skipped.',
          );
        }

        if (project.buildCommand) {
          await append('system', `Step 5/8 — building: ${project.buildCommand}`);
          await this.runProjectCommand(project, project.buildCommand, environment, logStreamer);
        } else {
          await append('system', 'Step 5/8 — no build command configured; skipped.');
        }

        await append('system', 'Step 6/8 — stopping the current process if necessary…');
        await this.processes.stopForDeploy(project, 'Stopping current process for deployment…');

        await append('system', 'Step 7/8 — starting the new process…');
        await setDesiredState(project.id, 'running');
        await this.processes.start(project.id);

        await append('system', 'Step 8/8 — saving deployment metadata…');
        const completed = new Date();
        await append(
          'system',
          `Deployment succeeded in ${((completed.getTime() - start.getTime()) / 1000).toFixed(1)}s.`,
        );
        await saveDeploymentMetadata(project.id, {
          lastCommitHash: commit.hash,
          lastCommitMessage: commit.message,
          lastDeployedAt: completed,
        });
        await finishDeployment(deploymentId, {
          status: 'success',
          deploymentLogs: logParts.join('').slice(0, MAX_STORED_DEPLOYMENT_LOGS),
          error: null,
          commitHash: commit.hash,
          commitMessage: commit.message,
          completedAt: completed,
        });
        const finished = await getDeployment(deploymentId);
        if (finished) {
          events.emit('deploymentChanged', toDeploymentDto(finished, project.name));
        }
        events.emit('projectChanged', project.id);
        return toDeploymentDto(finished ?? currentDeployment!, project.name);
      } catch (error) {
        const message = cleanLogLine(errorMessage(error), secrets);
        await append('stderr', `Deployment failed: ${message}`);
        const completed = new Date();
        const current = await this.git
          .currentCommit(project.installDirectory)
          .catch(() => ({ hash: null, message: null, branch: project.branch }));
        await finishDeployment(deploymentId, {
          status: 'failed',
          deploymentLogs: logParts.join('').slice(0, MAX_STORED_DEPLOYMENT_LOGS),
          error: message,
          commitHash: current.hash,
          commitMessage: current.message,
          completedAt: completed,
        });
        const finished = await getDeployment(deploymentId);
        if (finished) {
          events.emit('deploymentChanged', toDeploymentDto(finished, project.name));
        }
        await this.logs.recordSystem(project.id, null, `Deployment failed: ${message}`);
        events.emit('notification', {
          level: 'error',
          message: `Deployment of ${project.name} failed: ${message}`,
        });
        logger.error({ err: error, projectId }, 'deployment failed');
        throw new AppError(`Deployment failed: ${message}`, {
          statusCode: error instanceof AppError ? error.statusCode : 500,
          code: 'deployment_failed',
          details: { deploymentId },
        });
      } finally {
        logStreamer.flush();
      }
    });
  }

  private async runProjectCommand(
    project: ProjectRow,
    rawCommand: string,
    environment: Record<string, string>,
    log: ReturnType<typeof lineBuffer>,
  ): Promise<void> {
    const parsed = parseCommand(rawCommand, 'Project command');
    const env = safeChildEnv({
      ...environment,
      PROCESS_MANAGER_PROJECT_ID: project.id,
      // Do not force NODE_ENV here: npm treats NODE_ENV=production as
      // --omit=dev, which would hide build tools such as tsc/vite.
    });
    try {
      await runProcess(parsed.file, parsed.args, {
        cwd: project.installDirectory,
        env,
        timeoutMs: config.commandTimeoutMs,
        maxOutputBytes: 2 * 1024 * 1024,
        onStdout: (chunk) => log.push('stdout', chunk),
        onStderr: (chunk) => log.push('stderr', chunk),
      });
    } catch (error) {
      throw new AppError(
        `Command "${parsed.raw}" failed: ${errorMessage(error)}`,
        { statusCode: 500, code: 'project_command_failed' },
      );
    }
  }
}

/**
 * Split arbitrary process chunks into lines while keeping one closure for the
 * whole deployment. Trailing partial output is flushed in the deployment
 * finally block.
 */
function lineBuffer(emit: (stream: 'stdout' | 'stderr', line: string) => void) {
  const buffers: Record<'stdout' | 'stderr', string> = { stdout: '', stderr: '' };
  return {
    push(stream: 'stdout' | 'stderr', chunk: string) {
      const parts = (buffers[stream] + chunk).split('\n');
      buffers[stream] = parts.pop() ?? '';
      for (const line of parts) {
        if (line.trim()) emit(stream, line.replace(/\r$/, ''));
      }
    },
    flush() {
      for (const stream of ['stdout', 'stderr'] as const) {
        if (buffers[stream].trim()) emit(stream, buffers[stream].replace(/\r$/, ''));
        buffers[stream] = '';
      }
    },
  };
}
