import type {FC} from 'react';
import {Composition} from 'remotion';
import {Showcase} from './Showcase';
import {DURATION, FPS, HEIGHT, WIDTH} from './timeline';

export const RemotionRoot: FC = () => {
  return (
    <Composition
      id="NotchIslandShowcase"
      component={Showcase}
      durationInFrames={DURATION}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
};
