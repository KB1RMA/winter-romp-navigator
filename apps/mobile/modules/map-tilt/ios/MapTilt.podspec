Pod::Spec.new do |s|
  s.name           = 'MapTilt'
  s.version        = '1.0.0'
  s.summary        = 'Tilts the map with two fingers at any comfortable distance'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'Romp Navigator'
  s.homepage       = 'https://github.com/expo/expo'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
