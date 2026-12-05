import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { DeploymentDto, ProjectDto, ProjectUpdateInput } from '@process-manager/shared';
import { api, ApiError } from '@/lib/api';

function getErrorMessage(error: unknown): string {
  return error instanceof ApiError || error instanceof Error
    ? error.message
    : 'Something went wrong';
}

export function syncProjectCaches(queryClient: ReturnType<typeof useQueryClient>, project: ProjectDto) {
  queryClient.setQueryData(['project', project.id], project);
  queryClient.setQueryData<ProjectDto[]>(['projects'], (current) =>
    current
      ? current.map((entry) => (entry.id === project.id ? project : entry))
      : [project],
  );
  void queryClient.invalidateQueries({ queryKey: ['overview'] });
}

export type ProjectAction = 'start' | 'stop' | 'restart' | 'deleteProcess';

const actionLabels: Record<ProjectAction, string> = {
  start: 'started',
  stop: 'stopped',
  restart: 'restarted',
  deleteProcess: 'process stopped',
};

export function useProjectLifecycleAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ projectId, action }: { projectId: string; action: ProjectAction }) => {
      switch (action) {
        case 'start':
          return api.projects.start(projectId);
        case 'stop':
          return api.projects.stop(projectId);
        case 'restart':
          return api.projects.restart(projectId);
        case 'deleteProcess':
          return api.projects.deleteProcess(projectId);
      }
    },
    onSuccess: (project, variables) => {
      syncProjectCaches(queryClient, project);
      toast.success(`Application ${actionLabels[variables.action]}`, {
        description: project.name,
      });
    },
    onError: (error) => {
      toast.error('Action failed', { description: getErrorMessage(error) });
    },
  });
}

export function useDeployProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      projectId,
      force,
      installDependencies,
      commitHash,
    }: {
      projectId: string;
      force?: boolean;
      installDependencies?: boolean;
      commitHash?: string;
    }) => api.projects.deploy(projectId, { force, installDependencies, commitHash }),
    onSuccess: (deployment: DeploymentDto) => {
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['project', deployment.projectId] });
      void queryClient.invalidateQueries({
        queryKey: ['project-deployments', deployment.projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['deployments'] });
      void queryClient.invalidateQueries({
        queryKey: ['project-sessions', deployment.projectId],
      });
      toast.success('Deployment succeeded', {
        description: deployment.commitMessage ?? deployment.commitHash ?? deployment.projectName,
      });
    },
    onError: (error) => {
      toast.error('Deployment failed', { description: getErrorMessage(error) });
    },
  });
}

export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, input }: { projectId: string; input: ProjectUpdateInput }) =>
      api.projects.update(projectId, input),
    onSuccess: (project) => {
      syncProjectCaches(queryClient, project);
      toast.success('Configuration saved');
    },
    onError: (error) => {
      toast.error('Could not save configuration', { description: getErrorMessage(error) });
    },
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.projects.create,
    onSuccess: (project) => {
      syncProjectCaches(queryClient, project);
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      toast.success('Project registered', {
        description: `${project.name} is ready to deploy.`,
      });
    },
    onError: (error) => {
      toast.error('Could not register project', { description: getErrorMessage(error) });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      deleteDirectory,
      confirmName,
    }: {
      projectId: string;
      deleteDirectory: boolean;
      confirmName?: string;
    }) => api.projects.remove(projectId, deleteDirectory, confirmName),
    onSuccess: (_result, variables) => {
      queryClient.removeQueries({ queryKey: ['project', variables.projectId] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['overview'] });
      toast.success('Project removed');
    },
    onError: (error) => {
      toast.error('Could not remove project', { description: getErrorMessage(error) });
    },
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.settings.update,
    onSuccess: (settings) => {
      queryClient.setQueryData(['settings'], settings);
      toast.success('Settings saved');
    },
    onError: (error) => {
      toast.error('Could not save settings', { description: getErrorMessage(error) });
    },
  });
}
