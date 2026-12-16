import { packager } from '@electron/packager'

// Ship only application files and production dependencies.
const files = new Set([
  '/main.js', '/bridge.js', '/security.js', '/recovery.js', '/launch.js', '/package.json',
  '/orbit.png', '/ui', '/ui/index.html', '/ui/app.js', '/ui/style.css'
])
const result = await packager({
  electronZipDir: process.env.ELECTRON_ZIP_DIR, dir: '.', name: 'Orbit', out: 'build', icon: 'orbit',
  asar: process.platform === 'darwin' ? {unpackDir:'node_modules/node-pty'} : true,
  ignore: file => {
    if (!file) return false
    if (file === '/node_modules/.bin' || file.endsWith('/.package-lock.json')) return true
    if (file === '/node_modules' || file.startsWith('/node_modules/')) {
      return /\.pdb$/.test(file) || (file.includes('/node-pty/prebuilds/') &&
        !file.includes('/prebuilds/'+process.platform+'-'+process.arch))
    }
    return !files.has(file)
  }
})
console.log(result.join('\n'))
