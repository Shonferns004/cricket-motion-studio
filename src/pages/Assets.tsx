import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Download, ExternalLink, Image as ImageIcon, Images, Search, Shield, Trash2, Upload, X } from 'lucide-react';
import type { AssetRecord } from '@/domain/types';
import { useBootstrap, useInvalidateAll } from '@/hooks/useStudio';
import { api } from '@/lib/api';
import { Badge, Button, CopyButton, EmptyState, Input, Modal, Tabs, toast } from '@/components/ui';
import { cn, bytes } from '@/lib/utils';

const KINDS = [
  { value: 'all', label: 'All assets' },
  { value: 'crest', label: 'Crests' },
  { value: 'portrait', label: 'Portraits' },
  { value: 'background', label: 'Backgrounds' },
  { value: 'icon', label: 'Icons' },
  { value: 'upload', label: 'Uploads' },
];

export function AssetsPage() {
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<AssetRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const assets = data?.assets ?? [];

  const filtered = useMemo(() => {
    let list = assets;
    if (kind !== 'all') list = list.filter((a) => a.kind === kind);
    if (query.trim()) list = list.filter((a) => `${a.name} ${a.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase()));
    return list;
  }, [assets, kind, query]);

  const upload = async (file: File) => {
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await api.createAsset({ name: file.name.replace(/\.[^.]+$/, ''), src: String(reader.result), kind: 'upload', license: 'User supplied — verify rights', size: bytes(file.size) });
        await invalidate();
        toast('Asset uploaded', `${file.name} is now available in the studio.`, 'ok');
      } catch (err) {
        toast('Upload failed', err instanceof Error ? err.message : 'Unknown error', 'error');
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => setUploading(false);
    reader.readAsDataURL(file);
  };

  const remove = async (asset: AssetRecord) => {
    try {
      await api.deleteAsset(asset.id);
      await invalidate();
      setPreview(null);
      toast('Asset removed', asset.name);
    } catch (err) {
      toast('Delete failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">Assets Library</h1>
          <p className="mt-1.5 text-[11.5px] text-muted">{assets.length} assets · original crests, illustrated portraits, broadcast textures and uploads.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="md" variant="outline" icon={<PenToolIcon />} onClick={() => navigate('/studio')}>Open studio</Button>
          <Button size="md" variant="primary" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => fileRef.current?.click()} loading={uploading}>Upload asset</Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-ink-700/80 pb-2">
        <Tabs tabs={KINDS.map((k) => ({ ...k, count: k.value === 'all' ? assets.length : assets.filter((a) => a.kind === k.value).length }))} value={kind} onChange={setKind} className="border-none" />
        <div className="relative ml-auto w-[230px]">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search assets" className="h-7 pl-7 text-[11px]" />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<Images className="h-6 w-6" />} title="No assets in this view" description="Upload an image or clear the filter." />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {filtered.map((asset) => (
            <button
              key={asset.id}
              onClick={() => setPreview(asset)}
              className="group overflow-hidden rounded-[6px] border border-ink-700 bg-ink-850 text-left transition-colors hover:border-ink-600"
            >
              <div className="relative aspect-square overflow-hidden bg-ink-900">
                <img src={asset.src} alt={asset.name} className="h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute left-1.5 top-1.5"><Badge tone={asset.kind === 'upload' ? 'accent' : 'neutral'} className="bg-black/60 text-white/90 border-white/15">{asset.kind}</Badge></span>
              </div>
              <div className="border-t border-ink-700/70 px-2 py-1.5">
                <p className="truncate text-[10px] text-paper">{asset.name}</p>
                <p className="truncate text-[8px] text-muted">{asset.license ?? 'Original artwork'}</p>
              </div>
            </button>
          ))}
          <button
            onClick={() => fileRef.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-[6px] border border-dashed border-ink-600 bg-ink-850/30 text-muted transition-colors hover:border-accent/40 hover:text-paper"
          >
            <Upload className="h-5 w-5" />
            <span className="text-[9.5px]">Upload</span>
          </button>
        </div>
      )}

      <div className="mt-5 flex items-start gap-2 rounded-[6px] border border-ink-700 bg-ink-850 p-3">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
        <div>
          <p className="text-[10.5px] font-medium text-paper">Bundled artwork is original</p>
          <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted">Crests, portraits and backgrounds were authored for this studio as placeholders. They are not official team or player marks. Uploaded assets carry the uploader's responsibility to clear broadcast rights.</p>
        </div>
      </div>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview?.name ?? 'Asset'}
        description={preview ? `${preview.kind} · ${preview.license ?? 'Original artwork'}` : ''}
        width="max-w-[720px]"
        footer={
          preview ? (
            <>
              {preview.kind === 'upload' && <Button variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => void remove(preview)}>Delete</Button>}
              <CopyButton value={preview.src} label="Copy data URL" />
              <Button variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => navigate('/studio')}>Use in studio</Button>
            </>
          ) : null
        }
      >
        {preview && (
          <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-[5px] border border-ink-700 bg-ink-900">
              <img src={preview.src} alt={preview.name} className="h-full w-full object-contain p-3" />
            </div>
            <div className="space-y-2">
              <div>
                <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Asset ID</p>
                <p className="break-all font-mono text-[9px] text-paper/80">{preview.id}</p>
              </div>
              <div>
                <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Kind</p>
                <Badge tone={preview.kind === 'upload' ? 'accent' : 'neutral'}>{preview.kind}</Badge>
              </div>
              <div>
                <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Tags</p>
                <p className="text-[10px] text-muted">{preview.tags.join(' · ')}</p>
              </div>
              <div>
                <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Licensing</p>
                <p className="text-[10px] leading-relaxed text-muted">{preview.license}</p>
              </div>
              <div>
                <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Used as</p>
                <p className="text-[10px] leading-relaxed text-muted">Available in Design Studio → Assets. Click an asset to insert it as a new image layer.</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function PenToolIcon() {
  return <ExternalLink className="h-3.5 w-3.5" />;
}
