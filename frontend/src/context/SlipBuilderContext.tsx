import React, { createContext, useContext, useState } from 'react';

export interface CustomSlipLeg {
  id: string;
  sport: 'football' | 'cricket' | 'basketball' | 'tennis';
  match_id: number;
  fixture: string;
  league: string;
  market: string;
  pick: string;
  odds: number;
  probability: number; // 0..1
  ev_edge?: string;
  kickoff_utc?: string;
}

interface SlipBuilderContextValue {
  legs: CustomSlipLeg[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  addLeg: (leg: CustomSlipLeg) => void;
  removeLeg: (id: string) => void;
  toggleLeg: (leg: CustomSlipLeg) => void;
  hasLeg: (id: string) => boolean;
  clearSlip: () => void;
}

const SlipBuilderContext = createContext<SlipBuilderContextValue | null>(null);

export const SlipBuilderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [legs, setLegs] = useState<CustomSlipLeg[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  const addLeg = (leg: CustomSlipLeg) => {
    setLegs((prev) => (prev.some((l) => l.id === leg.id) ? prev : [...prev, leg]));
  };

  const removeLeg = (id: string) => {
    setLegs((prev) => prev.filter((l) => l.id !== id));
  };

  const hasLeg = (id: string) => legs.some((l) => l.id === id);

  const toggleLeg = (leg: CustomSlipLeg) => {
    setLegs((prev) =>
      prev.some((l) => l.id === leg.id) ? prev.filter((l) => l.id !== leg.id) : [...prev, leg],
    );
  };

  const clearSlip = () => setLegs([]);

  return (
    <SlipBuilderContext.Provider
      value={{ legs, isOpen, setIsOpen, addLeg, removeLeg, toggleLeg, hasLeg, clearSlip }}
    >
      {children}
    </SlipBuilderContext.Provider>
  );
};

export function useSlipBuilder(): SlipBuilderContextValue {
  const ctx = useContext(SlipBuilderContext);
  if (!ctx) {
    throw new Error('useSlipBuilder must be used within SlipBuilderProvider');
  }
  return ctx;
}
