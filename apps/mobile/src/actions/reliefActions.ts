import { readBundled } from '@/services/reliefFiles';

/** Hands one bundled file to the 3D view, which runs in a web view and cannot open files itself. */
export const readReliefFile = (name: string) => readBundled(name);
