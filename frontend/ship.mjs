import {cpSync,existsSync,rmSync,copyFileSync} from 'node:fs';
const site = '../fitpulse/fitpulse_server/web/site';
for (const file of ['index.html','coach.html','_next','moves']) {
  if (!existsSync('out/'+file)) throw new Error('Missing '+file);
}
rmSync(site,{recursive:true,force:true});
cpSync('out',site,{recursive:true});
for(const license of ['ANATOMY-LICENSE.txt','EXERCISES-LICENSE.txt','manrope-LICENSE.txt','inter-LICENSE.txt']) copyFileSync(license,site+'/'+license);
