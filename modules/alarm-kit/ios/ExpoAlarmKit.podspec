Pod::Spec.new do |s|
  s.name           = 'ExpoAlarmKit'
  s.version        = '1.0.0'
  s.summary        = 'Schedules reminder alarms with Apple AlarmKit (iOS 26+).'
  s.description    = 'Local Expo module wrapping AlarmKit. Named ExpoAlarmKit so the Swift module does not shadow Apple\'s AlarmKit framework.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # AlarmKit exists only on iOS 26+, but the app deploys to older iOS versions.
  # Weak-link it so the binary still launches there; every AlarmKit symbol is
  # guarded with `if #available(iOS 26.0, *)` in Swift.
  s.weak_frameworks = 'AlarmKit'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
