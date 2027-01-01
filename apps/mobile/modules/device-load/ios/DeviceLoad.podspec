Pod::Spec.new do |s|
  s.name           = 'DeviceLoad'
  s.version        = '1.0.0'
  s.summary        = 'Memory, heat, GPS and battery readings, for judging the app on a real device'
  s.author         = 'No Whining'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
