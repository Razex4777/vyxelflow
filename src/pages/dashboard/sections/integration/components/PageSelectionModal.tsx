import { useState } from 'react';
import { Facebook, Check, Sparkles } from 'lucide-react';
import { Dialog, DialogHeader, DialogContent, DialogFooter, Button } from '../../../../../global/components/ui';
import { cn } from '../../../../../utils/cn';
import { IntegrationEntity } from '../Integration/types';

interface PageSelectionModalProps {
  entities: IntegrationEntity[];
  onConfirm: (selectedEntities: IntegrationEntity[]) => void;
  onCancel: () => void;
  saving: boolean;
}

export const PageSelectionModal = ({ entities, onConfirm, onCancel, saving }: PageSelectionModalProps) => {
  // Initialize with empty selection - user must explicitly select entities
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleEntity = (entityId: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(entityId)) {
      newSet.delete(entityId);
    } else {
      newSet.add(entityId);
    }
    setSelectedIds(newSet);
  };

  const toggleAll = () => {
    if (selectedIds.size === entities.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(entities.map(e => e.id)));
    }
  };

  const handleConfirm = () => {
    const selectedEntities = entities.filter(e => selectedIds.has(e.id));
    onConfirm(selectedEntities);
  };

  return (
    <Dialog open={true} onClose={onCancel}>
      <DialogHeader onClose={onCancel}>
        <div className="flex items-center gap-3">
          <div className="flex p-2 rounded-xl bg-[#c5f04a]/10 border border-[#c5f04a]/20 gap-2 items-center">
            <Facebook className="w-5 h-5 text-[#c5f04a]" />
          </div>
          <div>
            <h2 className="font-bold text-white">Select Pages to Connect</h2>
            <p className="text-xs text-neutral-500">Choose which Facebook pages to enable AI chat</p>
          </div>
        </div>
      </DialogHeader>

      <DialogContent className="space-y-3">
        {/* Select all toggle */}
        <button
          onClick={toggleAll}
          className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] transition-colors"
        >
          <span className="text-sm text-neutral-400">
            {selectedIds.size === entities.length ? 'Deselect All' : 'Select All'}
          </span>
          <span className="text-xs text-neutral-500">
            {selectedIds.size}/{entities.length}
          </span>
        </button>

        {/* Entity list */}
        <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
          {entities.map(entity => {
            const isSelected = selectedIds.has(entity.id);

            return (
              <button
                key={entity.id}
                onClick={() => toggleEntity(entity.id)}
                className={cn(
                  "w-full flex items-center gap-3 p-4 rounded-xl border transition-all duration-200 text-left",
                  isSelected
                    ? "bg-[#c5f04a]/[0.04] border-[#c5f04a]/20"
                    : "bg-white/[0.02] border-white/[0.06] hover:border-white/[0.12]"
                )}
              >
                {/* Checkbox */}
                <div className={cn(
                  "w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all duration-200",
                  isSelected
                    ? "bg-[#c5f04a] border-transparent"
                    : "border-white/20"
                )}>
                  {isSelected && <Check className="w-3 h-3 text-[#0a0b0d]" />}
                </div>

                {/* Entity icon */}
                <div className={cn(
                  "p-2 rounded-lg",
                  isSelected ? "bg-[#c5f04a]/10" : "bg-white/[0.04]"
                )}>
                  <Facebook className={cn(
                    "w-4 h-4",
                    isSelected ? "text-[#c5f04a]" : "text-neutral-500"
                  )} />
                </div>

                {/* Entity info */}
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    "font-medium truncate",
                    isSelected ? "text-white" : "text-neutral-300"
                  )}>
                    {entity.name}
                  </p>
                  <p className="text-[10px] font-mono text-neutral-500 truncate flex items-center gap-1">
                    Facebook Page
                    <span className="opacity-50">•</span>
                    {entity.id}
                  </p>
                </div>

                {/* AI badge */}
                {isSelected && (
                  <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 text-white shadow-sm border border-white/10">
                    <Sparkles className="w-3 h-3 text-[#c5f04a]" />
                    <span className="text-[10px] font-semibold">AI enabled</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </DialogContent>

      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={handleConfirm}
          disabled={selectedIds.size === 0 || saving}
          loading={saving}
          icon={<Facebook className="w-4 h-4" />}
          className="text-[#0a0b0d]"
          style={{ backgroundColor: '#c5f04a' }}
        >
          Connect {selectedIds.size} Page{selectedIds.size !== 1 ? 's' : ''}
        </Button>
      </DialogFooter>
    </Dialog>
  );
};
