import { Asset } from 'expo-asset';
import { glyphRanges } from '@/model/assets';
import { Directory, File, Paths } from 'expo-file-system';

export const FONT_NAME = 'Noto Sans Medium';

/** Copies the bundled label font to where the map engine can look it up by name, with no network. */
export const installGlyphs = async () => {
  const directory = new Directory(Paths.document, 'glyphs', FONT_NAME);
  directory.create({ intermediates: true, idempotent: true });
  await Promise.all(
    Object.entries(glyphRanges).map(async ([range, module]) => {
      const target = new File(directory, `${range}.pbf`);
      if (target.exists) return;
      const { localUri, uri } = await Asset.fromModule(module).downloadAsync();
      await new File(localUri ?? uri).copy(target);
    }),
  );

  return `${new Directory(Paths.document, 'glyphs').uri.replace(/\/$/, '')}/{fontstack}/{range}.pbf`;
};
