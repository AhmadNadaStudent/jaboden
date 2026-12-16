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
    [25,177.14,183.51],[24,407.75,413.04],[23,637.03,641.53],
    [22,923.57,928.99],[21,1220.66,1224.96],[20,1662.77,1668.47],
    [19,1836.99,1840.91],[18,2108.4,2112.59],[17,2278.42,2282.31],
    [16,2458.11,2463.16],[15,2654.35,2659.49],[14,2929.57,2933.15],
    [13,3117.94,3122.87],[12,3347.16,3352.48],[11,3610.17,3615.12],[10,3694.54,3700.12],[9,4009.45,4014.8]
  ]
};
// Isolate full approach sentences, ending before the direction-specific
// door side and track number. Run with "arr" to rebuild only arrivals.
const arrivals={
  cKoANqbuhAE:[
    [1,3128.12,3134.37],
    [2,2974.42,2980.91],
    [3,2863.48,2870.25],
    [5,2161.03,2167.51],
    [6,2019.06,2025.14],
    [7,1451.13,1454.11],
    [8,1124.62,1131.58],
    [15,3186.12,3197.25],
    [16,3682.4,3689.54],
    [17,3837.31,3844.33],
    [18,3968.46,3975.46],
    [19,4106.76,4113.19],
    [20,4326.7,4332.95],
    [21,4512.21,4518.57],
    [25,5774.68,5781.86],
    [26,5970.84,5977.56]
  ],
  WzA7Op0HU7c:[
    [0,779.78,793.51],
    [-1,3326.12,3347.03],
    [9,4167.5,4172.06],
    [12,3538.31,3551.95],
    [14,3038.98,3045.74],
    [22,1131.38,1145.14],
    [23,775.63,793.51],
    [24,547.4,551.6]
  ]
};
const names={WzA7Op0HU7c:[[10,3882.44,3883.91],[11,3613.97,3615.02],[12,3650.95,3652.16]]};
for(const [kind,table] of [['next',cuts],['arr',arrivals],['st',names]])
for(const [source,list] of Object.entries(table))for(const [number,start,end] of list){
  const suffix=source==='cKoANqbuhAE'?'east':'west';
  const name=number===-1?'kon-safety-loop':number===0?'kon-arrive-reminder':kind+'-C'+String(number).padStart(2,'0')+(kind==='next'?'-'+suffix:'');
  if(process.argv.length>2&&!process.argv.slice(2).some(s=>s===name||s===kind))continue;
  const filter='highpass=f=170,lowpass=f=6700,loudnorm=I=-18:TP=-2:LRA=7,afade=t=in:d=0.05,afade=t=out:d=0.08:st='+(end-start-.08);
  execFileSync(ffmpeg,['-v','error','-y','-ss',String(start),'-i','work/loop-'+source+'.webm',
    '-t',String(end-start),'-af','atrim=duration='+(end-start)+','+filter,'-ac','1','-ar','44100',
    '-b:a','96k','-metadata','comment=https://youtu.be/'+source+'?t='+Math.floor(start),
    'SFX/announcer/'+name+'.mp3']);
}
