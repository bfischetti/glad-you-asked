Pod::Spec.new do |s|
  s.name           = 'NotebookStorage'
  s.version        = '1.0.0'
  s.summary        = 'A folder for the notebook database that iCloud device backups leave out'
  s.author         = 'Glad You Asked'
  s.homepage       = 'https://github.com/bfischetti/glad-you-asked'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
