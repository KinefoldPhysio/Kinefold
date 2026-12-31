const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')
const config = getDefaultConfig(__dirname)
config.watchFolders.push(path.resolve(__dirname, '../src/lib'))
// Expo resolves its own nested native packages before the app-level fallback.
config.maxWorkers = 2
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')]
module.exports = config
