import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  Ticket,
  CheckCircle2,
  Flag,
  Target,
  Trophy,
  FileText,
} from 'lucide-react';
import { toPng, toBlob } from 'html-to-image';
import { API_BASE_URL } from '../../api/client';
import { DailyPredictionSlip } from '../../api/types';
import { formatDayDisplay } from '../../lib/utils';
import { TeamLogo } from '../common/TeamLogo';
import { LeagueLogo } from '../common/LeagueLogo';

export interface ShareSlipModalProps {
  isOpen: boolean;
  onClose: () => void;
  slip: DailyPredictionSlip | null;
  dateStr: string;
  timeZone: 'UTC' | 'local' | string;
}

export function buildSlipShareText(slip: DailyPredictionSlip, dateStr: string): string {
  const lines = [
    `TACTICX ${slip.source_tag || 'AI Slip'} (${dateStr}) — ${slip.title}`,
    `Combined Odds: ${slip.total_odds.toFixed(2)}x | Win Prob: ${slip.win_probability}%${slip.ev_edge ? ` | ${slip.ev_edge}` : ''}${slip.recommended_stake ? ` | Stake: ${slip.recommended_stake}` : ''}${slip.outcome_status && slip.outcome_status !== 'PENDING' ? ` | Status: ${slip.outcome_status}${slip.unit_pnl ? ` (${slip.unit_pnl})` : ''}` : ''}`,
    '---',
    ...slip.picks.map(
      (p, idx) =>
        `${idx + 1}. [${p.league}] ${p.fixture} -> ${p.pick} @ ${p.odds.toFixed(2)} (${Math.round((p.probability > 1 ? p.probability / 100 : p.probability) * 100)}%)${p.ev_edge ? ` [${p.ev_edge}]` : ''}`
    ),
  ];
  return lines.join('\n');
}

export const ShareSlipModal: React.FC<ShareSlipModalProps> = ({
  isOpen,
  onClose,
  slip,
  dateStr,
  timeZone,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Truly transparent 1px fallback so any unavailable remote image never renders a colored square.
  const IMAGE_PLACEHOLDER =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const captureOptions = {
    quality: 0.95,
    pixelRatio: 2,
    backgroundColor: '#0B101C',
    cacheBust: false,
    imagePlaceholder: IMAGE_PLACEHOLDER,
  };

  // Inline external CDN <img> elements as same-origin data URLs via /sports/logo-proxy
  // so html-to-image renders crisp team & league logos instead of CORS-tainted placeholders.
  const withInlinedLogos = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const root = cardRef.current;
    if (!root) return fn();
    const imgs = Array.from(root.querySelectorAll('img'));
    const originals: Array<{ img: HTMLImageElement; src: string }> = [];
    await Promise.all(
      imgs.map(async (img) => {
        const src = img.getAttribute('src') || '';
        if (!src.startsWith('https://')) return;
        originals.push({ img, src });
        try {
          const proxyUrl = `${API_BASE_URL}/sports/logo-proxy?url=${encodeURIComponent(src)}`;
          const res = await fetch(proxyUrl);
          if (!res.ok) return;
          const blob = await res.blob();
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(blob);
          });
          if (dataUrl.startsWith('data:image/')) {
            img.setAttribute('src', dataUrl);
          }
        } catch {
          // Keep original src if proxy fails; imagePlaceholder handles fallback cleanly
        }
      }),
    );
    try {
      return await fn();
    } finally {
      originals.forEach(({ img, src }) => img.setAttribute('src', src));
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !slip) return null;

  const handleDownload = async () => {
    if (!cardRef.current) return;
    try {
      setIsCapturing(true);
      const dataUrl = await withInlinedLogos(() => toPng(cardRef.current!, captureOptions));
      const link = document.createElement('a');
      link.download = `tacticx-slip-${slip.type}-${dateStr}.png`;
      link.href = dataUrl;
      link.click();
      setStatusMessage('PNG image downloaded successfully!');
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error('Download failed:', err);
      setStatusMessage('Could not generate image');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleCopyImage = async () => {
    if (!cardRef.current) return;
    try {
      setIsCapturing(true);
      const blob = await withInlinedLogos(() => toBlob(cardRef.current!, captureOptions));
      if (blob && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedImage(true);
        setStatusMessage('Slip PNG copied to clipboard!');
        setTimeout(() => {
          setCopiedImage(false);
          setStatusMessage(null);
        }, 3000);
        return;
      }
      // Graceful fallback if ClipboardItem PNG write is unavailable in browser context
      await handleCopyText();
      setStatusMessage('Clipboard PNG restricted here; copied formatted slip text instead.');
    } catch (err) {
      console.error('Copy failed:', err);
      try {
        await handleCopyText();
        setStatusMessage('Clipboard PNG unavailable here; copied formatted text + use Download PNG.');
      } catch {
        setStatusMessage('Clipboard copying unavailable; click Download PNG.');
      }
    } finally {
      setIsCapturing(false);
    }
  };

  const handleCopyText = async () => {
    if (!slip) return;
    try {
      await navigator.clipboard.writeText(buildSlipShareText(slip, dateStr));
      setCopiedText(true);
      setStatusMessage('Slip text copied to clipboard!');
      setTimeout(() => {
        setCopiedText(false);
        setStatusMessage(null);
      }, 2500);
    } catch {
      setStatusMessage('Text clipboard unavailable');
    }
  };

  const outcomeBadgeClass =
    slip.outcome_status === 'WON'
      ? 'bg-[#C2FF38]/20 text-[#C2FF38] border-[#C2FF38]/40'
      : slip.outcome_status === 'LOST'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : slip.outcome_status === 'LIVE'
      ? 'bg-rose-500 text-white border-rose-400'
      : 'bg-[#1D1D22] text-slate-300 border-[#2A2A32]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg bg-[#141417] border border-[#2A2A32] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Sticky Modal Header with Title & Close Button */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2A2A32] bg-[#141417] shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#C2FF38]" />
            <h3 className="font-bold text-sm sm:text-base text-white font-sans">
              Share &amp; Copy Betting Slip
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1D1D22] transition-colors focus:outline-none focus:ring-1 focus:ring-[#C2FF38]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body: Graphic Slip Card */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          <div
            ref={cardRef}
            className="rounded-2xl border border-[#2A2A32] bg-[#0B101C] p-4 sm:p-5 space-y-4 shadow-xl text-left"
          >
            {/* Card Top Branding */}
            <div className="flex items-center justify-between pb-3 border-b border-[#2A2A32]">
              <div className="flex items-center gap-2">
                <img
                  src="/icon.svg"
                  alt="TacticX"
                  className="w-5 h-5 rounded shrink-0"
                  width={20}
                  height={20}
                  crossOrigin="anonymous"
                />
                <span className="font-black text-sm tracking-wider text-white font-sans">
                  TACTIC<span className="text-[#C2FF38]">X</span>
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#141417] text-[#C2FF38] border border-[#2A2A32]">
                  {slip.source_tag || 'AI Slip'}
                </span>
                {slip.outcome_status && slip.outcome_status !== 'PENDING' && (
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold ${outcomeBadgeClass}`}>
                    {slip.outcome_status}{slip.unit_pnl ? ` (${slip.unit_pnl})` : ''}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {formatDayDisplay(dateStr, timeZone)}
              </span>
            </div>

            {/* Slip Title & Combined Odds Banner */}
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#141417] via-[#1D1D22] to-[#141417] border border-[#2A2A32] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {slip.rank && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 font-bold flex items-center gap-1">
                      <Trophy className="w-2.5 h-2.5 text-amber-400" />
                      <span>Rank #{slip.rank}</span>
                    </span>
                  )}
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#C2FF38] font-bold">
                    {slip.badge}
                  </span>
                  {slip.ev_edge && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/20">
                      {slip.ev_edge}
                    </span>
                  )}
                  {slip.recommended_stake && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold">
                      Stake {slip.recommended_stake}
                    </span>
                  )}
                  {slip.clv_pct !== undefined && slip.clv_pct !== null && (
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border font-bold ${
                      slip.clv_pct >= 0
                        ? 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/30'
                        : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    }`}>
                      CLV {slip.clv_pct >= 0 ? '+' : ''}{slip.clv_pct}%
                    </span>
                  )}
                </div>
                <h4 className="text-base font-extrabold text-white font-sans mt-0.5 truncate">
                  {slip.title}
                </h4>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-mono text-slate-400 uppercase">
                  {slip.is_single_match ? 'Single Odds' : 'Total Odds'}
                </div>
                <div className="text-xl font-black font-mono text-[#C2FF38]">
                  {slip.total_odds.toFixed(2)}x
                </div>
              </div>
            </div>

            {/* Picks List */}
            <div className="space-y-2">
              {slip.picks.map((pick, pIdx) => {
                const probPct = pick.probability > 1 ? Math.round(pick.probability) : Math.round(pick.probability * 100);
                return (
                  <div
                    key={pIdx}
                    className="p-3 rounded-xl bg-[#141417] border border-[#2A2A32] flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          {slip.source_tag?.toUpperCase().includes('CRICKET') ? (
                            <Trophy className="w-3.5 h-3.5 text-[#C2FF38] shrink-0" />
                          ) : (
                            <LeagueLogo league={pick.league_code || pick.league} size="xs" />
                          )}
                          <span>{pick.league}</span>
                          <span>•</span>
                          <span className="text-[#C2FF38] font-bold">
                            {probPct}% Model Prob
                          </span>
                          {pick.ev_edge && (
                            <span className="text-amber-300 font-bold">• {pick.ev_edge}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 mt-0.5 truncate">
                          {(() => {
                            const [home, away] = pick.fixture.includes(' vs ')
                              ? pick.fixture.split(' vs ')
                              : [pick.fixture, ''];
                            return (
                              <>
                                {home && <TeamLogo teamName={home.trim()} logoUrl={pick.home_team_logo} size="xs" />}
                                <span className="truncate">{home}</span>
                                {away && (
                                  <>
                                    <span className="text-slate-500 text-[10px]">vs</span>
                                    <TeamLogo teamName={away.trim()} logoUrl={pick.away_team_logo} size="xs" />
                                    <span className="truncate">{away}</span>
                                  </>
                                )}
                              </>
                            );
                          })()}
                        </div>
                        <div className="text-xs font-bold text-white mt-0.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#C2FF38] shrink-0" />
                          <span className="truncate">{pick.pick}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400 font-sans">Odds</div>
                        <div className="text-xs font-mono font-bold text-[#C2FF38] bg-[#0B101C] px-2 py-1 rounded border border-[#2A2A32] mt-0.5">
                          {pick.odds.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    {pick.projected_stats && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#2A2A32]/60 text-[10px] font-mono">
                        {pick.projected_stats.corners_total !== undefined && (
                          <div className="flex items-center gap-1 bg-[#0B101C] px-1.5 py-0.5 rounded border border-[#2A2A32] text-[#3b82f6]">
                            <Flag className="w-2.5 h-2.5 text-[#3b82f6]" />
                            <span>~{pick.projected_stats.corners_total} Corn</span>
                            {pick.projected_stats.corners_home !== undefined && pick.projected_stats.corners_away !== undefined && (
                              <span className="text-slate-500 text-[9px]">({pick.projected_stats.corners_home}-{pick.projected_stats.corners_away})</span>
                            )}
                          </div>
                        )}
                        {pick.projected_stats.cards_total !== undefined && (
                          <div className="flex items-center gap-1 bg-[#0B101C] px-1.5 py-0.5 rounded border border-[#2A2A32] text-amber-300">
                            <span className="w-2 h-2.5 bg-amber-400 rounded-[1px] inline-block shadow-[0_0_4px_rgba(251,191,36,0.5)]" />
                            <span>~{pick.projected_stats.cards_total} Cards</span>
                          </div>
                        )}
                        {pick.projected_stats.shots_on_target !== undefined && (
                          <div className="flex items-center gap-1 bg-[#0B101C] px-1.5 py-0.5 rounded border border-[#2A2A32] text-cyan-300">
                            <Target className="w-2.5 h-2.5 text-cyan-400" />
                            <span>~{pick.projected_stats.shots_on_target} SoT</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {slip.signals && slip.signals.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {slip.signals.map((s, sIdx) => (
                  <span key={sIdx} className="px-2 py-0.5 rounded bg-[#141417] border border-[#2A2A32] text-[10px] font-mono text-slate-300">
                    {s}
                  </span>
                ))}
              </div>
            )}

            {/* Card Footer */}
            <div className="pt-3 border-t border-[#2A2A32] flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Win Probability: <strong className="text-white">{slip.win_probability}%</strong></span>
              <span>{slip.source_tag || 'TacticX Quant Engine'}</span>
            </div>
          </div>
        </div>

        {/* Sticky Footer: Action Buttons */}
        <div className="p-4 border-t border-[#2A2A32] bg-[#141417] shrink-0 sticky bottom-0 z-20 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={handleCopyImage}
              disabled={isCapturing}
              className="py-2.5 px-3 rounded-xl text-xs font-sans font-bold bg-[#1D1D22] hover:bg-[#2A2A32] text-white border border-[#2A2A32] transition-colors flex items-center justify-center gap-1.5"
            >
              {copiedImage ? <Check className="w-4 h-4 text-[#C2FF38]" /> : <Copy className="w-4 h-4 text-[#C2FF38]" />}
              <span>{copiedImage ? 'Copied!' : 'Copy Image'}</span>
            </button>

            <button
              onClick={handleCopyText}
              disabled={isCapturing}
              className="py-2.5 px-3 rounded-xl text-xs font-sans font-bold bg-[#1D1D22] hover:bg-[#2A2A32] text-slate-200 border border-[#2A2A32] transition-colors flex items-center justify-center gap-1.5"
            >
              {copiedText ? <Check className="w-4 h-4 text-[#C2FF38]" /> : <FileText className="w-4 h-4" />}
              <span>{copiedText ? 'Copied!' : 'Copy Text'}</span>
            </button>

            <button
              onClick={handleDownload}
              disabled={isCapturing}
              className="py-2.5 px-3 rounded-xl text-xs font-sans font-bold bg-[#C2FF38] hover:bg-[#a8e62e] text-[#0B101C] transition-colors flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Save PNG</span>
            </button>
          </div>

          {statusMessage && (
            <div className="text-xs font-mono text-center text-[#C2FF38]">
              {statusMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
