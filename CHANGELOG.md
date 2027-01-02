# Changelog

## [1.6.0](https://github.com/KB1RMA/winter-romp-navigator/compare/services-v1.5.0...services-v1.6.0) (2027-01-02)


### Features

* turn and tilt the 3D map with a draggable sphere ([#104](https://github.com/KB1RMA/winter-romp-navigator/issues/104)) ([1868da0](https://github.com/KB1RMA/winter-romp-navigator/commit/1868da01d79a6a80795659ca06e0f03b2302bc474757e8373dc930186b65a86f))

## [1.5.0](https://github.com/KB1RMA/winter-romp-navigator/compare/services-v1.4.0...services-v1.5.0) (2027-01-01)


### Features

* **web:** show this device's location on the normal map ([#102](https://github.com/KB1RMA/winter-romp-navigator/issues/102)) ([56fcea7](https://github.com/KB1RMA/winter-romp-navigator/commit/56fcea76df68a4da5d1813228c93cabf420f6903dc050e48da06554784c7a60e))
* **web:** show this device's position in a driving view ([#98](https://github.com/KB1RMA/winter-romp-navigator/issues/98)) ([66c79a4](https://github.com/KB1RMA/winter-romp-navigator/commit/66c79a49e3ae3953f8be27539510c5ab5e3eaa6f5d80fddd50433817bfe344a6))


### Bug Fixes

* keep removed trails from returning to the map ([d41bfda](https://github.com/KB1RMA/winter-romp-navigator/commit/d41bfda81178208ed1c8e8345ef08d8c22699919923145bc5952a6e5e4648568))
* **mobile:** never show a wrongly dated position as current ([#100](https://github.com/KB1RMA/winter-romp-navigator/issues/100)) ([e22dc90](https://github.com/KB1RMA/winter-romp-navigator/commit/e22dc9008b2111bf23d3aa3e6a21a3e6a52162905c564384a06cae8eded6275f))
* **web:** fit every way out on small phones with wide letters ([#101](https://github.com/KB1RMA/winter-romp-navigator/issues/101)) ([997240d](https://github.com/KB1RMA/winter-romp-navigator/commit/997240d8297a89d3a3ff32c7f8494d38d151f5b4836fb0c6c41fc7abc086487c))


### Performance Improvements

* load the 3D map's files without a slow text round trip ([#97](https://github.com/KB1RMA/winter-romp-navigator/issues/97)) ([4873cbd](https://github.com/KB1RMA/winter-romp-navigator/commit/4873cbd4e05d832fe36a64a6ee285af35cc835249c6bfe1a785ddd0f26ef1f4f))

## [1.4.0](https://github.com/KB1RMA/winter-romp-navigator/compare/services-v1.3.0...services-v1.4.0) (2027-01-01)


### Features

* let people hide other groups from the map ([#91](https://github.com/KB1RMA/winter-romp-navigator/issues/91)) ([e0af9e6](https://github.com/KB1RMA/winter-romp-navigator/commit/e0af9e6a899ee13f74eabe4bfd4612d4e3f63e7c1bc68ad2c09512eff1517715))
* show GPS and battery stats over the maps ([#93](https://github.com/KB1RMA/winter-romp-navigator/issues/93)) ([854371e](https://github.com/KB1RMA/winter-romp-navigator/commit/854371ec293d1b30ec1aefe6473a29cc4cc135b17cc804874ed3e9282d4f93fc))


### Bug Fixes

* **deps:** combine the open Dependabot updates ([#85](https://github.com/KB1RMA/winter-romp-navigator/issues/85)) ([1cdf623](https://github.com/KB1RMA/winter-romp-navigator/commit/1cdf623ed6ba8b978d89b076fe02e596f5f22ecbc14edb1c71719124465533d9))
* show or hold back shared positions that are far off ([#92](https://github.com/KB1RMA/winter-romp-navigator/issues/92)) ([121292a](https://github.com/KB1RMA/winter-romp-navigator/commit/121292a1b78cbd5d3db7334f555c2a2f65d05aad0a255884b906f46707c64f50))

## [1.3.0](https://github.com/KB1RMA/winter-romp-navigator/compare/services-v1.2.0...services-v1.3.0) (2026-12-31)


### Features

* add a drop shadow so the home page video stands out from the photo ([82f45ec](https://github.com/KB1RMA/winter-romp-navigator/commit/82f45ecf845f8fab177c50044101729ce8b4b19bbf851f9c4dc62cc307c46fb1))
* add a footer to the website and account pages with the year, version and a GitHub link ([82f45ec](https://github.com/KB1RMA/winter-romp-navigator/commit/82f45ecf845f8fab177c50044101729ce8b4b19bbf851f9c4dc62cc307c46fb1))
* describe No Whining as a companion app for the Winter Romp ([82f45ec](https://github.com/KB1RMA/winter-romp-navigator/commit/82f45ecf845f8fab177c50044101729ce8b4b19bbf851f9c4dc62cc307c46fb1))
* describe No Whining as a companion app for the Winter Romp ([#80](https://github.com/KB1RMA/winter-romp-navigator/issues/80)) ([4caa6f8](https://github.com/KB1RMA/winter-romp-navigator/commit/4caa6f8dda77afb27bd29a269efb9b6ba805c6a15dcca628dc466c26e01edd33))
* rebuild the website with server-rendered React ([#81](https://github.com/KB1RMA/winter-romp-navigator/issues/81)) ([3f81ccf](https://github.com/KB1RMA/winter-romp-navigator/commit/3f81ccfbd5847ed5bebfab055aa6b5b166b6ce1f0a35ba0e94c6163581cce8f4))
* show aerial photos in site videos and start new installs on them ([#82](https://github.com/KB1RMA/winter-romp-navigator/issues/82)) ([fb13ea2](https://github.com/KB1RMA/winter-romp-navigator/commit/fb13ea23c1bfb44b800b6fb94372e61496ddec80ff5d39093b740861fdb00ff3))
* unify site headers and clarify who gets access ([#76](https://github.com/KB1RMA/winter-romp-navigator/issues/76)) ([f950a36](https://github.com/KB1RMA/winter-romp-navigator/commit/f950a364301075f3d10df6b2d5ccd4f70e671783b20f528b33343e6a46af87cf))


### Bug Fixes

* **mobile:** keep trail panel button labels whole ([#83](https://github.com/KB1RMA/winter-romp-navigator/issues/83)) ([340a2df](https://github.com/KB1RMA/winter-romp-navigator/commit/340a2dfc0d179c2f1bf524ba6e02a9e7901aa81c472a61c482c173d9abf71750))

## [1.2.0](https://github.com/KB1RMA/winter-romp-navigator/compare/services-v1.1.0...services-v1.2.0) (2026-12-31)


### Features

* show an event photo behind the website hero ([#73](https://github.com/KB1RMA/winter-romp-navigator/issues/73)) ([6b1168a](https://github.com/KB1RMA/winter-romp-navigator/commit/6b1168a72d76164f96c211c577006b1418a55d9e320d37f40322d9766e7f9c8d))


### Bug Fixes

* show the version and commit of each build ([#72](https://github.com/KB1RMA/winter-romp-navigator/issues/72)) ([082f234](https://github.com/KB1RMA/winter-romp-navigator/commit/082f2341358df69d9c643693646fd513f362531392906f1028b8c752b37470e9))

## [1.1.0](https://github.com/KB1RMA/winter-romp-navigator/compare/services-v1.0.0...services-v1.1.0) (2026-12-31)


### Features

* show extra 3D details in the phone apps ([#66](https://github.com/KB1RMA/winter-romp-navigator/issues/66)) ([164b27f](https://github.com/KB1RMA/winter-romp-navigator/commit/164b27f5ed9df69f8f36f1b2efeda66716952831d542f2c5e2b95264b9a8e54d))

## 1.0.0 (2026-12-30)


### Bug Fixes

* **web:** make the drone close-up a switch ([#58](https://github.com/KB1RMA/winter-romp-navigator/issues/58)) ([ba12067](https://github.com/KB1RMA/winter-romp-navigator/commit/ba120679ce2e11af00afec160fa35887ecc9776a0ea93338f30cacb2710bfde9))
