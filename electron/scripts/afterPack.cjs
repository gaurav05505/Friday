const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  const projectRoot = context.packager.projectDir;
  const srcNodeModules = path.join(projectRoot, 'backend', 'node_modules');
  const destNodeModules = path.join(context.appOutDir, 'resources', 'backend', 'node_modules');

  if (!fs.existsSync(srcNodeModules)) {
    throw new Error(`backend/node_modules missing at ${srcNodeModules}. Run "npm --prefix backend install" first.`);
  }

  console.log(`  • copying backend/node_modules -> ${destNodeModules}`);
  fs.cpSync(srcNodeModules, destNodeModules, {
    recursive: true,
    force: true,
    dereference: true,
  });
};
