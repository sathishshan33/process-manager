import * as React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type { ProjectDto } from '@process-manager/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useDeleteProject } from '@/hooks/use-project-actions';

export function DeleteProjectDialog({
  project,
  trigger,
  onDeleted,
}: {
  project: ProjectDto;
  trigger: React.ReactNode;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [deleteDirectory, setDeleteDirectory] = React.useState(false);
  const [confirmation, setConfirmation] = React.useState('');
  const mutation = useDeleteProject();

  React.useEffect(() => {
    if (open) {
      setDeleteDirectory(false);
      setConfirmation('');
    }
  }, [open]);

  const canDelete = !deleteDirectory || confirmation === project.name;

  const remove = async () => {
    await mutation.mutateAsync({
      projectId: project.id,
      deleteDirectory,
      confirmName: confirmation,
    });
    setOpen(false);
    onDeleted?.();
  };

  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <Dialog open={open} onOpenChange={(next) => !mutation.isPending && setOpen(next)}>
        <DialogContent className="max-w-md gap-0 p-0">
          <DialogHeader className="pr-12">
            <div className="mb-1 flex h-8 w-8 items-center justify-center rounded-lg border border-danger/25 bg-danger/[0.07]">
              <AlertTriangle className="h-4 w-4 text-danger" />
            </div>
            <DialogTitle>Delete {project.name}?</DialogTitle>
            <DialogDescription>
              The project is removed from Process-manager and its process is stopped. This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-4 rounded-md border border-line bg-white/[0.015] px-3.5 py-3">
              <div>
                <Label className="normal-case tracking-normal text-[12px] text-ink">
                  Also delete the installation directory
                </Label>
                <p className="mt-1 break-all font-mono text-[10px] leading-4 text-subtle">
                  {project.installDirectory}
                </p>
                <p className="mt-1 text-[10px] text-danger/70">
                  Repository files, build output, and uncommitted work will be destroyed.
                </p>
              </div>
              <Switch checked={deleteDirectory} onCheckedChange={setDeleteDirectory} />
            </div>

            {deleteDirectory ? (
              <div className="space-y-1.5">
                <Label htmlFor="delete-confirmation" required>
                  Type {project.name} to confirm
                </Label>
                <Input
                  id="delete-confirmation"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  placeholder={project.name}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!canDelete || mutation.isPending}
              onClick={() => void remove()}
            >
              {mutation.isPending ? (
                <span className="h-3.5 w-3.5 animate-spin rounded-full border border-current border-t-transparent" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Delete project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
