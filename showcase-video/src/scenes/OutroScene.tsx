import type {FC} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {OutroCard} from '../components/OutroCard';
import {SCENES} from '../timeline';

export const OutroScene: FC<{accent: string}> = ({accent}) => {
  const local = useCurrentFrame();
  const {fps} = useVideoConfig();
  // The card is authored against the master timeline, so shift the local
  // sequence frame back into absolute frames.
  const frame = local + SCENES.outro.from;
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <OutroCard frame={frame} fps={fps} accent={accent} />
    </div>
  );
};
