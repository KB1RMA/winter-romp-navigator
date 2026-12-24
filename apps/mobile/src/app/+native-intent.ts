import type { NativeIntent } from 'expo-router';
import { routeFor } from '@/model/signIn';

export const redirectSystemPath: NonNullable<
  NativeIntent['redirectSystemPath']
> = ({ path, initial }) => routeFor(path, initial);
