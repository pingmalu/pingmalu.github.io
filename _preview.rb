# Windows RubyInstaller x64. Build through Jekyll's API without native live-reload extensions.
require 'rubygems/package'
require 'fileutils'
Encoding.default_external = Encoding::UTF_8
ENV['JEKYLL_NO_BUNDLER_REQUIRE'] = 'true'
File.read('Gemfile.lock').scan(/^    (\S+) \(([^)]+)\)/).each do |name, version|
  next if version.include?('linux') || %w[eventmachine em-websocket http_parser.rb bigdecimal json listen rb-inotify rb-fsevent ffi jekyll-watch].include?(name)
  id = "#{name}-#{version}"
  dir = File.expand_path("vendor/preview/#{id}")
  unless File.directory?(dir)
    FileUtils.mkdir_p('vendor/preview')
    package = "vendor/preview/#{id}.gem"
    cached = Dir["vendor/bundle/ruby/*/cache/#{id}.gem"].first
    unless cached
      puts "Downloading #{id}"
      system('curl.exe', '-fsSL', '--retry', '2', "https://rubygems.org/gems/#{id}.gem", '-o', package, exception: true)
    end
    Gem::Package.new(cached || package).extract_files(dir + '.tmp')
    File.rename(dir + '.tmp', dir)
  end
  $LOAD_PATH.unshift("#{dir}/lib")
end
require 'jekyll'
require 'webrick'
def build
  Jekyll::Site.new(Jekyll.configuration({})).process
  puts 'Preview: http://127.0.0.1:11122/'
end
def snapshot
  Dir['{_posts,_layouts,_includes,_plugins,static}/**/*', '*.{html,md,xml,yml}'].map { |p| [p, File.mtime(p)] }
end
last = snapshot
build
exit if ARGV.include?('--build')
server = WEBrick::HTTPServer.new(Port: 11122, BindAddress: '127.0.0.1', DocumentRoot: File.expand_path('_site'))
trap('INT') { server.shutdown }
Thread.new do
  loop do
    sleep 1
    begin
      current = snapshot
      next if current == last
      last = current
      build
    rescue StandardError => e
      warn e.full_message
    end
  end
end
server.start
