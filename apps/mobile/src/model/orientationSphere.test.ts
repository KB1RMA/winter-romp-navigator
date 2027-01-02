import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcOver, draggedBy, onSphere } from './orientationSphere.ts';

const near = (actual: number, expected: number) => {
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${String(actual)} is not ${String(expected)}`,
  );
};

test('seen from above, the sphere is a compass', () => {
  const above = { bearing: 0, pitch: 0 };
  near(onSphere(0, 0, above).y, -1);
  near(onSphere(90, 0, above).x, 1);
  near(onSphere(0, 90, above).x, 0);
  near(onSphere(0, 90, above).depth, 1);
});

test('facing east puts east at the top and north on the left', () => {
  const east = { bearing: 90, pitch: 0 };
  near(onSphere(90, 0, east).y, -1);
  near(onSphere(0, 0, east).x, -1);
});

test('leaning over raises the top and puts what is ahead on the far side', () => {
  const leaning = { bearing: 0, pitch: 60 };
  near(onSphere(0, 90, leaning).y, -Math.sin(Math.PI / 3));
  near(onSphere(0, 0, leaning).y, -0.5);
  assert.ok(onSphere(0, 0, leaning).depth < 0);
  assert.ok(onSphere(180, 0, leaning).depth > 0);
});

test('lines over the top leave out the far side', () => {
  const points = (pitch: number) =>
    arcOver(0, { bearing: 0, pitch }, 40).split(/[ML]/).length;
  assert.ok(points(60) < points(0));
});

test('the near side of the sphere goes with the finger', () => {
  const from = { bearing: 30, pitch: 50 };
  const before = onSphere(210, 20, from);
  const right = onSphere(210, 20, draggedBy(from, { x: 20, y: 0 }, 78));
  const down = onSphere(210, 20, draggedBy(from, { x: 0, y: 20 }, 78));
  assert.ok(right.x > before.x);
  assert.ok(down.y > before.y);
});

test('a drag goes around past north, and stops at the limits of the tilt', () => {
  const from = { bearing: 350, pitch: 50 };
  assert.equal(draggedBy(from, { x: 20, y: 0 }, 78).bearing, 10);
  assert.equal(draggedBy(from, { x: -360, y: 0 }, 78).bearing, 350);
  assert.equal(draggedBy(from, { x: 0, y: 200 }, 78).pitch, 0);
  assert.equal(draggedBy(from, { x: 0, y: -200 }, 78).pitch, 78);
});
