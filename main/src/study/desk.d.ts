/// <reference types="vite/client" />
import type { Vector3 } from 'three';
import type { StudySceneEngine } from '../scene/StudySceneEngine';
import type { studySoundscape } from '../lib/studySoundscape';
import type { StationId } from '../data/studyData';

export interface DeskPrepareHelpers {
  arrange?: (engine: StudySceneEngine, three: typeof import('three')) => void;
  engrave?: (engine: StudySceneEngine, three: typeof import('three')) => void;
  meterCorners?: (engine: StudySceneEngine) => (() => void);
}

declare global {
  interface Window {
    demo: {
      page: string;
      station: StationId;
      skip?: boolean;
      readonly fonts: Promise<FontFace[][]>;
      prepare(engine: StudySceneEngine, three: typeof import('three'), helpers?: DeskPrepareHelpers): void;
      syncView?(view: StationId, listening: boolean): void;
      ready(engine: StudySceneEngine, sound: typeof studySoundscape): void;
      copy(text: string): Promise<boolean>;
      cueLeft(): void;
      water(): void;
      touchPaper(id: string): void;
      reveal(engine: StudySceneEngine): void;
      paperWheel?(event: WheelEvent): boolean;
      paperView?(eye: Vector3, target: Vector3, dt: number): void;
      frame?(dt: number): void;
      readLight?(): void;
      updateReceipt?(time: string): void;
    };
  }
}
