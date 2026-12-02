import type {FC} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {IntroTitle} from '../components/IntroTitle';

export const IntroScene: FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <IntroTitle frame={frame} fps={fps} accent={accent} />
    </div>
  );
};
