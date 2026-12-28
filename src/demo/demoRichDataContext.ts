import { createContext, useContext } from 'react';
import type { DemoRichDataset } from './demoRichData';

export const DemoRichDataContext = createContext<DemoRichDataset | null>(null);

export function useDemoRichData(): DemoRichDataset | null {
  return useContext(DemoRichDataContext);
}
