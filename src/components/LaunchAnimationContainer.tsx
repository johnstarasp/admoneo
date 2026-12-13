import { LaunchAnimation } from './LaunchAnimation';
import { useLaunchAnimation, type LaunchAnimationOptions } from './launch/use-launch-animation';

/** Runs the launch timeline (splash hand-off, the cat rises and blinks, glide onto the Home header) and draws it. */
export const LaunchAnimationContainer = (props: LaunchAnimationOptions) => {
  const a = useLaunchAnimation(props);
  return <LaunchAnimation {...a} />;
};
