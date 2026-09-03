import * as esbuild from 'esbuild';
import fs from 'fs/promises';

async function build() {
  try {
    // Read the metadata block
    const meta = await fs.readFile('src/meta.js', 'utf8');

    // Build the script
    await esbuild.build({
      entryPoints: ['src/main.js'],
      bundle: true,
      outfile: 'dist/XFilter.user.js',
      format: 'iife',
      banner: {
        js: meta
      },
      minify: false,
    });
    console.log('Build completed successfully.');
  } catch (error) {
    console.error('Build failed:', error);
    process.exit(1);
  }
}

build();
