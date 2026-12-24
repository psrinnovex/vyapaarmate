Pod::Spec.new do |s|
  s.name           = 'VyapaarMateAppIcon'
  s.version        = '1.0.0'
  s.summary        = 'The VyapaarMate home-screen icon'
  s.description    = 'Switches the home-screen icon between the ones built into the app'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'PSHR InnovEx'
  s.homepage       = 'https://www.vyapaarmate.com'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
