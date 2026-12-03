import {mkdirSync,copyFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
const require=createRequire(import.meta.url);
const root=resolve(dirname(require.resolve('chess.js')),'../..');
mkdirSync('public/assets/games',{recursive:true});
copyFileSync(resolve(root,'dist/esm/chess.js'),'public/assets/games/chess.js');
copyFileSync(resolve(root,'LICENSE'),'public/assets/games/chess-LICENSE.txt');
