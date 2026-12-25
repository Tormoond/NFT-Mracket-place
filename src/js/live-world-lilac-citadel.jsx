import { createPremiumWorld } from './live-premium';
import * as world from './premium-world-lilac-citadel';

export const { images, detail } = world;
export const World = createPremiumWorld(world);
