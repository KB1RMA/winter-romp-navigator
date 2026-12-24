import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isHidden } from './access.ts';
import {
  casingColor,
  flatLook,
  reliefLook,
  styledLook,
  trailLayers,
} from './mapStyle.ts';
import { trailLegend } from './trailLegend.ts';
import {
  quickStyleOf,
  quickStyles,
  resolveTrailStyle,
  standardTrailStyle,
  trailPalettes,
  trailStyleOptions,
} from './trailStyle.ts';

test('settings saved without a style, or with one not known here, are standard', () => {
  assert.deepEqual(resolveTrailStyle(), standardTrailStyle);
  assert.deepEqual(
    resolveTrailStyle({ thickness: 'huge', background: 'dimmed' }),
    { ...standardTrailStyle, background: 'dimmed' },
  );
});

test('a quick style is recognized until one of its choices changes', () => {
  quickStyles.forEach(({ value, style }) => {
    assert.equal(quickStyleOf(style), value);
  });
  assert.equal(
    quickStyleOf({ ...standardTrailStyle, thickness: 'extra' }),
    null,
  );
});

test('thicker trails keep their dark edge, and the shared sizes stay as they were', () => {
  const look = flatLook(false, false);
  const before = structuredClone(look);
  const styled = styledLook(look, {
    ...standardTrailStyle,
    thickness: 'extra',
    textSize: 'extra',
  });
  assert.ok(styled.lineWidth[0] > look.lineWidth[0]);
  assert.equal(
    styled.casingWidth[0] - styled.lineWidth[0],
    look.casingWidth[0] - look.lineWidth[0],
  );
  assert.equal(styled.nameSize, look.nameSize * 1.5);
  assert.deepEqual(look, before);
});

test('3D names are as large on a tablet as the flat driving map draws them', () => {
  assert.equal(reliefLook(true).nameSize, flatLook(true, true).nameSize);
});

test('the chosen trail has a white edge or a glow, never both', () => {
  assert.equal(casingColor('a')[2], '#FFFFFF');
  assert.equal(casingColor('a', 'glow')[2], casingColor('a', 'glow')[3]);

  const glow = (highlight: 'edge' | 'glow') => {
    const style = { ...standardTrailStyle, highlight };
    const layer = trailLayers({ look: reliefLook(false), style }).find(
      ({ id }) => id === 'trail-glow',
    );

    return layer?.type === 'line' ? layer.paint?.['line-opacity'] : null;
  };

  assert.equal(glow('edge'), 0);
  assert.notEqual(glow('glow'), 0);
});

test('every style draws the arrows and question marks', () => {
  trailStyleOptions.colors.forEach(({ value }) => {
    const ids = trailLayers({
      look: reliefLook(false),
      style: { ...standardTrailStyle, colors: value },
    }).map(({ id }) => id);

    assert.ok(
      ['trail-one-way', 'arrows', 'trail-unconfirmed'].every((id) =>
        ids.includes(id),
      ),
    );
  });
});

test('markings can only appear sooner than usual, never later', () => {
  const zooms = (markings: 'normal' | 'farther' | 'farthest') =>
    trailLayers({
      look: reliefLook(false),
      style: { ...standardTrailStyle, markings },
    }).flatMap((layer) => ('minzoom' in layer ? [layer.minzoom ?? 0] : []));
  const usual = zooms('normal');

  assert.equal(usual.length, 4);
  assert.deepEqual(
    zooms('farther'),
    usual.map((zoom) => zoom - 1),
  );
  assert.deepEqual(
    zooms('farthest'),
    usual.map((zoom) => zoom - 2),
  );
});

test('a trail name never takes the place of a question mark', () => {
  // Where symbols collide, the later layer wins.
  const ids = trailLayers({ look: reliefLook(false) }).map(({ id }) => id);

  assert.ok(ids.indexOf('trail-unconfirmed') > ids.indexOf('trail-names'));
});

test('frozen only trails never look like the others', () => {
  Object.values(trailPalettes).forEach(({ frozen, ...others }) => {
    assert.ok(
      Object.values(others).every(({ color }) => color !== frozen.color),
    );
  });
});

test('the legend explains every color once', () => {
  assert.deepEqual(
    trailLegend('standard').map(({ meaning }) => meaning),
    ['Easy', 'Moderate', 'Hard', 'Not rated', 'Frozen ground only'],
  );
  assert.deepEqual(
    trailLegend('yellow').map(({ meaning }) => meaning),
    ['All other trails', 'Frozen ground only'],
  );
});

test('the map settings screen is locked with the rest of the map', () => {
  assert.equal(isHidden('map-settings', true), true);
});
