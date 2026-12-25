import { createPremiumWorld } from './live-premium';
import * as world from './premium-world-distant-galaxy';

export const { images, detail } = world;
export const World = createPremiumWorld(world);
