require 'digest'
require 'base64'

Jekyll::Hooks.register :site, :after_init do |site|
  root = site.in_source_dir('static')
  site.config['integrity'] = Dir.glob('**/*.{js,css}', base: root).to_h do |file|
    hash = Digest::SHA384.file(File.join(root, file)).base64digest
    [file, "sha384-#{hash}"]
  end
end
