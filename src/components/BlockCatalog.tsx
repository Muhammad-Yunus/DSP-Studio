import React, { useMemo, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  BarChart3,
  Cpu,
  Filter,
  GitBranch,
  Plus,
  Radio,
  Search,
  SlidersHorizontal,
  Waves,
  Zap,
} from 'lucide-react';
import { CATEGORY_META, DSP_BLOCKS } from '../dsp/blocks';
import { BlockCategory, BlockDefinition } from '../dsp/types';

interface BlockCatalogProps {
  onAddBlock: (type: string) => void;
}

export function getBlockIcon(type: string, category: BlockCategory) {
  const cls = 'w-4 h-4 shrink-0';
  switch (type) {
    case 'sine_osc':
    case 'multi_tone':
    case 'chirp_gen':
      return <AudioWaveform className={cls} />;
    case 'square_gen':
      return <Waves className={cls} />;
    case 'noise_gen':
    case 'awgn_channel':
      return <Zap className={cls} />;
    case 'qam_tx':
    case 'ofdm_tx':
      return <Radio className={cls} />;
    case 'fir_lowpass':
    case 'fir_highpass':
    case 'fir_bandpass':
    case 'fir_notch':
    case 'rrc_filter':
    case 'moving_avg':
      return <Filter className={cls} />;
    case 'mixer_nco':
    case 'pa_nonlinear':
    case 'phase_noise_cfo':
    case 'multipath_channel':
      return <Cpu className={cls} />;
    case 'spectrum_sink':
      return <BarChart3 className={cls} />;
    case 'scope_sink':
      return <Activity className={cls} />;
    case 'constellation_sink':
      return <GitBranch className={cls} />;
    default:
      if (category === 'math') return <SlidersHorizontal className={cls} />;
      return <Cpu className={cls} />;
  }
}

const CATEGORIES: BlockCategory[] = [
  'sources',
  'modulation',
  'filters',
  'channel',
  'math',
  'analyzers',
];

export const BlockCatalog: React.FC<BlockCatalogProps> = ({ onAddBlock }) => {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<BlockCategory | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DSP_BLOCKS.filter((b) => {
      if (activeCategory !== 'all' && b.category !== activeCategory) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.shortDesc.toLowerCase().includes(q) ||
        b.type.toLowerCase().includes(q)
      );
    });
  }, [query, activeCategory]);

  const grouped = useMemo(() => {
    const map = new Map<BlockCategory, BlockDefinition[]>();
    for (const cat of CATEGORIES) {
      const items = filtered.filter((b) => b.category === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [filtered]);

  const handleDragStart = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData('application/dspsim-block', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside className="w-64 shrink-0 bg-slate-50 border-r border-slate-200 flex flex-col h-full select-none">
      <div className="p-3 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-semibold tracking-wider uppercase text-slate-500">
            DSP Block Catalog
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {DSP_BLOCKS.length} blocks
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter blocks..."
            aria-label="Filter DSP blocks"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white transition-colors"
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            All
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeCategory === cat
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {CATEGORY_META[cat].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {grouped.size === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No blocks match "{query}".
          </div>
        ) : (
          Array.from(grouped.entries()).map(([cat, items]) => (
            <section key={cat}>
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {CATEGORY_META[cat].label}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {items.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {items.map((block) => (
                  <div
                    key={block.type}
                    draggable
                    onDragStart={(e) => handleDragStart(e, block.type)}
                    onClick={() => onAddBlock(block.type)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onAddBlock(block.type);
                      }
                    }}
                    title={`Drag onto canvas or click to add ${block.name}`}
                    className="group bg-white border border-slate-200 hover:border-blue-500 rounded-md p-2.5 cursor-grab active:cursor-grabbing transition-colors flex items-start justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={CATEGORY_META[cat].accentColor}>
                          {getBlockIcon(block.type, cat)}
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {block.name}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 line-clamp-2">
                        {block.shortDesc}
                      </p>
                      <div className="mt-1.5 text-[10px] font-mono text-slate-400">
                        {block.inputs.length} in · {block.outputs.length} out
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className="p-1 rounded text-slate-400 group-hover:text-blue-600 group-hover:bg-blue-50 transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      <div className="px-3 py-2 border-t border-slate-200 bg-white text-[11px] text-slate-500">
        Drag block onto canvas or click to place.
      </div>
    </aside>
  );
};
