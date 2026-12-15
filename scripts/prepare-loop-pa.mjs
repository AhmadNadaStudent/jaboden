// Source recordings supplied for this project. Store the original audio
// tracks as work/loop-<YouTube ID>.webm. Cut times in seconds include room tone.
import {execFileSync} from 'node:child_process';
const ffmpeg=process.env.FFMPEG||'ffmpeg';
const cuts={
  cKoANqbuhAE:[
    [8,948.77,954.02],[7,1192.4,1198.31],[6,1930.1,1935.3],
    [5,2054.48,2059.42],[3,2468.54,2473.39],[2,2909.75,2914.51],
    [1,3015.79,3021.27],[15,3163.54,3168.42],[16,3539.35,3544.46],
    [18,3872.55,3877.99],[19,4030.12,4035.02],[20,4242.26,4247.16],
    [21,4369.77,4374.85],[26,5839.79,5845.21]
  ],
  WzA7Op0HU7c:[
    [25,177.14,183.51],[24,407.75,413.57],[23,637.03,641.53],
    [22,923.57,928.99],[21,1220.66,1224.96],[20,1662.77,1668.47],
    [19,1836.99,1840.91],[18,2108.4,2112.59],[17,2278.42,2282.5],
    [16,2458.11,2463.16],[15,2654.35,2659.49],[14,2929.57,2933.58],
    [13,3117.94,3122.87],[11,3610.17,3615.12],[10,3694.54,3700.12],[9,4009.45,4014.8]
  ]
};
for(const [source,list] of Object.entries(cuts))for(const [number,start,end] of list){
  const suffix=source==='cKoANqbuhAE'?'east':'west';
  const name='next-C'+String(number).padStart(2,'0')+'-'+suffix;
  if(process.argv[2]&&process.argv[2]!==name)continue;
  const filter='highpass=f=170,lowpass=f=6700,loudnorm=I=-18:TP=-2:LRA=7,afade=t=in:d=0.05,afade=t=out:d=0.08:st='+(end-start-.08);
  execFileSync(ffmpeg,['-v','error','-y','-ss',String(start),'-i','work/loop-'+source+'.webm',
    '-t',String(end-start),'-af','atrim=duration='+(end-start)+','+filter,'-ac','1','-ar','44100',
    '-b:a','96k','-metadata','comment=https://youtu.be/'+source+'?t='+Math.floor(start),
    'SFX/announcer/'+name+'.mp3']);
}
