import { createPremiumWorld } from './live-premium';
import * as world from './premium-world-space-travel';

export const { images, detail } = world;
export const World = createPremiumWorld(world);
