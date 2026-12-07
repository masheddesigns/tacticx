import React from 'react';
import { Percent, Cpu, Clock, ShieldCheck } from 'lucide-react';
import { CorePredictionSection, CutoffSection } from '../../api/types';
import { formatProbability, formatDecimalOdds } from '../../lib/utils';
import { ProbabilityBar } from './ProbabilityBar';
import { Badge } from '../common/Badge';
import { TeamLogo } from '../common/TeamLogo';

export interface CorePredictionCardProps {
  prediction: CorePredictionSection;
  cutoff?: CutoffSection;
  homeTeamName?: string;
  awayTeamName?: string;
}

export const CorePredictionCard: React.FC<CorePredictionCardProps> = ({
  prediction,
  cutoff,
  homeTeamName = 'Home',
  awayTeamName = 'Away',
}) => {
  return (
    <section aria-labelledby="core-prediction-heading" className="rounded-xl border border-[#2A2A32] bg-[#141417] p-5 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded bg-[#FEE100]/10 border border-[#FEE100]/20 text-[#FEE100]">
            <Percent className="w-4 h-4" />
          </div>
          <div>
            <h2 id="core-prediction-heading" className="font-semibold text-sm text-slate-100">Core 1X2 Probabilities</h2>
            <span className="text-[11px] font-mono text-slate-400">Neutral statistical model estimates</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {prediction.model_version && (
            <Badge variant="outline" size="sm">
              <Cpu className="w-3 h-3" />
              {prediction.model_version}
            </Badge>
          )}
          {prediction.calibration_state && (
            <Badge
              variant={prediction.calibration_state === 'calibrated' ? 'success' : 'default'}
              size="sm"
            >
              {prediction.calibration_state}
            </Badge>
          )}
        </div>
      </div>

      {/* Probability Visual Bar */}
      <ProbabilityBar
        home={prediction.home}
        draw={prediction.draw}
        away={prediction.away}
        homeTeamName={homeTeamName}
        awayTeamName={awayTeamName}
      />

      {/* 3 Outcome Cards */}
      {(() => {
        const h = prediction.home ?? 0;
        const d = prediction.draw ?? 0;
        const a = prediction.away ?? 0;
        const topOutcome = h >= d && h >= a ? 'home' : d >= a ? 'draw' : 'away';

        const outcomes = [
          {
            key: 'home' as const,
            label: `Home (${homeTeamName})`,
            prob: prediction.home,
            showLogo: true,
            teamName: homeTeamName,
            accentText: 'text-[#3b82f6]',
          },
          {
            key: 'draw' as const,
            label: 'Draw (Tie)',
            prob: prediction.draw,
            showLogo: false,
            teamName: '',
            accentText: 'text-zinc-300',
          },
          {
            key: 'away' as const,
            label: `Away (${awayTeamName})`,
            prob: prediction.away,
            showLogo: true,
            teamName: awayTeamName,
            accentText: 'text-[#FEE100]',
          },
        ];

        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {outcomes.map((o) => {
              const isFavorite = topOutcome === o.key;
              return (
                <div
                  key={o.key}
                  className={`p-4 rounded-xl text-center flex flex-col justify-between transition-all ${
                    isFavorite
                      ? 'bg-[#FEE100]/[0.06] border border-[#FEE100]/50 shadow-sm'
                      : 'bg-[#0B0B0D]/80 border border-[#2A2A32] hover:border-[#3A3A45]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-center gap-1.5 min-h-[20px]">
                      {o.showLogo && <TeamLogo teamName={o.teamName} size="xs" />}
                      <span className={`text-[11px] font-mono font-semibold uppercase tracking-wider truncate ${o.accentText}`}>
                        {o.label}
                      </span>
                    </div>
                    <div className="text-2xl font-mono font-extrabold text-white mt-1.5">
                      {formatProbability(o.prob)}
                    </div>
                    <span className="text-[10px] text-[#9ca3af] font-mono mt-0.5 block">
                      Model probability
                    </span>
                    <div className="mt-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#141417] border border-[#2A2A32]">
                      <span className="text-[10px] font-mono text-[#9ca3af]">ODDS</span>
                      <span
                        className={`text-xs font-mono font-bold ${
                          isFavorite ? 'text-[#FEE100]' : 'text-zinc-100'
                        }`}
                      >
                        {formatDecimalOdds(o.prob, true)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-[#2A2A32]/70 text-[10px] text-[#9ca3af] font-sans leading-tight">
                    Payout × <span className="font-mono text-zinc-200 font-semibold">{formatDecimalOdds(o.prob, true)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Technical Footnote: Mode & Cutoff */}
      <div className="pt-3 border-t border-[#2A2A32]/80 flex flex-wrap items-center justify-between text-[11px] font-mono text-slate-400 gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
          <span>Mode: {prediction.prediction_mode || 'strict_prematch'}</span>
        </div>
        {cutoff?.prediction_as_of && (
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Audit point: {cutoff.prediction_as_of}</span>
          </div>
        )}
      </div>
    </section>
  );
};
