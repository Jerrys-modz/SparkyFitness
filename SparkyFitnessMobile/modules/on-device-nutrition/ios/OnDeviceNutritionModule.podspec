Pod::Spec.new do |s|
  s.name           = 'OnDeviceNutritionModule'
  s.version        = '1.0.0'
  s.summary        = 'Reads nutrition labels, writes short summaries and parses typed meals on-device with Apple Foundation Models and Vision.'
  s.author         = 'SparkyFitness'
  s.homepage       = 'https://github.com/CodeWithCJ/SparkyFitness'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.license        = 'MIT'

  s.dependency 'ExpoModulesCore'
  # Weak: FoundationModels is missing before iOS 26, and a strong link would stop the app
  # from launching there.
  s.weak_frameworks = 'FoundationModels'

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
