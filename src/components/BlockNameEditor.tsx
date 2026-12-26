import React, { useId, useRef, useState } from 'react';
import { Check, Loader2, Pencil } from 'lucide-react';
import { BLOCK_NAME_LIMIT, validateBlockName } from '../services/blockNames';

interface BlockNameEditorProps {
  name: string;
  onRename?: (name: string) => Promise<void>;
}

export function BlockNameEditor({ name, onRename }: BlockNameEditorProps) {
  const inputId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function close() {
    setDraft(null);
    setError('');
    requestAnimationFrame(() => button.current?.focus());
  }

  if (draft === null || !onRename) {
    return (
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 font-syne text-lg font-bold text-slate-800 dark:text-white [overflow-wrap:anywhere]">
          {name}
        </h3>
        {onRename && (
          <button
            ref={button}
            type="button"
            onClick={() => setDraft(name)}
            aria-label="Rename block"
            className="neu-btn flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Rename
          </button>
        )}
      </div>
    );
  }

  const validation = validateBlockName(draft);
  const message = validation || error;
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !onRename || draft === null || validation || draft.trim() === name) return;
    setSaving(true);
    setError('');
    try {
      await onRename(draft.trim());
      close();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied') {
        setError('Rename denied. Check your Chief Warden access and the deployed Firestore rules.');
      } else if (!code && err instanceof Error) {
        setError(err.message);
      } else {
        setError('Could not save the block name. Check your connection and try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3" aria-label="Rename block"
      onKeyDown={event => {
        if (event.key === 'Escape' && !saving) close();
      }}>
      <div>
        <label htmlFor={inputId} className="block text-xs font-semibold mb-1.5">Block name</label>
        <input
          id={inputId}
          autoFocus
          onFocus={event => event.currentTarget.select()}
          type="text"
          value={draft}
          onChange={event => { setDraft(event.target.value); setError(''); }}
          maxLength={BLOCK_NAME_LIMIT}
          disabled={saving}
          aria-invalid={Boolean(message)}
          aria-describedby={inputId + '-hint'}
          className="neu-inset w-full px-3 py-2 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <p id={inputId + '-hint'} className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Students and staff will see the new name. The join code and complaints stay the same.
        </p>
      </div>
      {message && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{message}</p>}
      <div className="flex items-center justify-end gap-2">
        <button type="button" disabled={saving} onClick={close}
          className="neu-btn px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50">
          Cancel
        </button>
        <button type="submit" disabled={saving || Boolean(validation) || draft.trim() === name}
          className="neu-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {saving ? 'Saving…' : 'Save name'}
        </button>
      </div>
    </form>
  );
}
