# 3D view

The land as a surface, from the lidar heights, with the relief or photo and the trails on top. It works with no signal. The flat map stays the default.

On the map screen, **Flat / 3D** in the layers menu swaps the ground under the same buttons and panel, looking at the same spot. The choice is remembered. The flat map stays underneath and shows until the hills are built.

In 3D a see-through sphere takes the compass's place, here and on the [web map](web.md). Its equator is the land, the dashed line points up, and letters mark north, south, east and west. Dragging it turns and tilts the map, for anyone without two fingers on the map or a second mouse button, and the arrow keys do the same. On the web a tap puts north at the top. In the app the first tap after looking around does too; otherwise it switches between heading up and north up, as on the compass. It stays small, with only north lettered, and grows to show the rest while it is pointed at, touched or reached with the keyboard. An orange dot shows the truck's heading while that is current. The driving view keeps its compass, whose letters are easier to read at a glance.

The driving view offers the same choice, and it is the same setting: choosing 3D in either place chooses it in both. In 3D it keeps the driving view's cards and buttons. Dragging, pinching and tilting behave as on the flat map: the view stays put until **Back to my truck**. The map screen drops its own 3D map while the driving view is over it, so only one is in memory.

`/relief?practice=<id>` is a 3D practice drive on that trail, in demo mode only.

## How it is drawn

MapLibre Native, which draws the flat map, has no 3D terrain ([issue 252](https://github.com/maplibre/maplibre-native/issues/252)). Its web version, MapLibre GL JS, does. So the 3D view is a web view that runs only code and files from the app.

Options compared in December 2026, for Expo SDK 58 and React Native 0.88:

|                | MapLibre GL JS in a web view (chosen)                                       | three.js on `expo-gl`                                                    | three.js on `react-native-webgpu`                               |
| -------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------- |
| Works here     | Yes. Expo's own web view, `@expo/dom-webview`, is already in every build    | Yes, from 58.0.4                                                         | Needs React Native 0.81. Version 0.30, several releases a month |
| We would write | Height tiles and a style                                                    | Level of detail, draped lines, labels, arrows and touch                  | The same                                                        |
| Smoothness     | Own process, with compiled JavaScript. Busy app code cannot stall it        | Every frame on the app's JavaScript thread, beside location and matching | The same, unless moved to a worklet                             |
| Graphics       | WebGL 2, which the system runs on Metal                                     | OpenGL ES on iOS, which Apple has deprecated                             | Metal and Vulkan through a bundled engine, Dawn                 |
| Android        | The system web view, so speed varies by phone                               | OpenGL ES                                                                | Vulkan, Android 8 and up. Open crash reports                    |
| Main risk      | The system may stop the web view when memory is short. It then starts again | Everything is ours to maintain                                           | A young library with breaking releases                          |

The web view won because it needs no new graphics library, and the same style rules draw both maps, so marks for one-way and unconfirmed trails cannot drift far apart.

## Files

| File                               | Job                                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------- |
| `components/ReliefScene.tsx`       | The page in the web view (`'use dom'`): camera, truck, gestures                     |
| `components/OrientationSphere.tsx` | The sphere that turns and tilts the view, here and on the web map                   |
| `components/reliefEngine.ts`       | Starts MapLibre GL JS and answers all its requests from bundled files               |
| `components/reliefFollow.ts`       | Follows a truck, here and in the web map's [driving view](web.md#driving-view)      |
| `model/mapStyle.ts`                | What the flat and 3D maps draw, and in which colors                                 |
| `model/reliefStyle.ts`             | The 3D style: ground, hills and sky under those layers                              |
| `components/closeUpEngine.ts`      | Draws the [extra 3D details](map-pack.md#extra-3d-details), here and on the web map |
| `components/mapMarks.ts`           | Trucks, groups, reports and tracks, the same for both maps                          |
| `model/heightGrid.ts`              | Unpacks the heights and cuts them into tiles                                        |
| `components/ReliefMap.tsx`         | The app's side: loading, errors, the hill scale and the speed readout               |
| `components/ReliefDrive.tsx`       | Follows a truck. Takes what `useDrive` returns, as `DriveMap` does                  |
| `modules/device-load`              | Reads memory and heat                                                               |
| `scripts/copy-map-worker.mjs`      | Runs on install. Copies the engine's worker to where the app bundles it             |

- Every address starts with `romp://` and is answered by `readBundled`, which knows a fixed list of files, bundled or downloaded. Nothing is requested from a network.
- Trails, contours and streams are imported by the page, so a release build holds them twice.
- `react-dom` must be the same version as `react`, or the page stays blank. `overrides` in the root `package.json` pins it.

## What keeps it honest

- **Hill scale.** The land is gentle, so hills are drawn 3× taller unless changed, from real height up to 5×. The choice is remembered. The factor shows in Map settings, not on the map. It only stretches the picture: grades and distances in text come from the surveyed profiles.
- **Directions.** Arrows only where the whole trail has a settled direction. Anything known but not settled, and any trail that may be gone, gets a yellow `?`.
- **Positions.** The truck turns gray by the same rule as the driving view. Other trucks carry their age. Made-up ones are purple, under the practice bar or the simulation banner.
- **Beyond the survey.** The ground eases to one level over about 400 m and the photo there is faded. A line on screen says so when the trail or truck is out there.
- **Lock.** `app/_layout.tsx` covers `/relief` and the map like any other route.

## Measuring it on a real device

The simulator uses the Mac's graphics, so its numbers say little. In a **release** build, turn on **3D speed stats** in Map settings, then choose 3D in the layers menu.

| Line                     | Meaning                                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `fps`                    | Frames the view could have drawn. Falls below 60 only when it cannot keep up                    |
| `drawn`                  | Frames it did draw. About 30 while following, by design, and 0 when nothing moves               |
| `slowest`                | Longest wait between frames. Over 100 ms shows as a jerk                                        |
| `App`, `device has left` | iOS does not count the web view as part of the app, so watch how far `left` falls when it opens |
| `Heat`                   | From the system. `hot` means it is slowing the device down                                      |
| `restarted`              | Times the system stopped the web view. Anything above 0 on a drive is a problem                 |

To judge it for driving, turn on demo mode, start a practice drive, tap **Faster**, and leave it for an hour on the windshield mount and charger. It is good enough if the worst second stays above 24 fps, heat stays below `hot` and it never restarts.

## Not checked yet

As of December 2026 it has run only in a development build on an iPad simulator, upright and sideways. Still open:

- A release build, where the page and its files load from the app instead of the dev server.
- iPhone and Android.
- Speed, memory and heat on a real device.

A development build logs `Unable to find the 'DomWebView' view` each time the view opens. Expo's wrapper sends the first props before the web view is mounted, then sends them again when the page is ready, so the view still works.
