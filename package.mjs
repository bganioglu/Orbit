import { packager } from '@electron/packager'

// Ship only application files and production dependencies.
const files = new Set([
  '/main.js','/usage.cjs','/ui/usage.js','/terminal-tree.cjs','/saved-devices.cjs','/preview.cjs','/hub.js','/windows-host.cjs','/runner.cjs','/engine.cjs','/schedule.cjs','/handoffs.cjs','/workflows.cjs','/git-ops.cjs','/provider.cjs','/ui/diff.js','/ui/agents.js','/ui/agents.css', '/reminders.js', '/ui/todo-model.js', '/ui/todo.js', '/ui/todo.css', '/bridge.js', '/security.js', '/recovery.js', '/launch.js', '/package.json',
  '/orbit.png', '/ui', '/ui/index.html', '/ui/app.js', '/ui/layout.js', '/ui/controls.js', '/ui/style.css'
])
const arch = process.env.ORBIT_TARGET_ARCH || process.arch
const result = await packager({
  arch,
  electronZipDir: process.env.ELECTRON_ZIP_DIR, dir: '.', name: 'Orbit', out: 'build', icon: 'orbit',
  asar: process.platform === 'darwin' ? {unpackDir:'node_modules/node-pty'} : true,
  ignore: file => {
    if (!file) return false
    if (file === '/node_modules/.bin' || file.endsWith('/.package-lock.json')) return true
    if (file === '/node_modules' || file.startsWith('/node_modules/')) {
      return /\.pdb$/.test(file) || (file.includes('/node-pty/prebuilds/') &&
        !file.includes('/prebuilds/'+process.platform+'-'+arch))
    }
    return !files.has(file)
  }
})
console.log(result.join('\n'))
