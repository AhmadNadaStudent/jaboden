/// <reference types="vite/client" />
// Same file roles as SFX/sound.cfg, using the names and case on disk.
// Vite resolves the URLs in development and fingerprints only the clips
// used by the simulator for production. Run 1, 3, 5 and 7 repeat the even WAVs.
import trainData from '../SFX/train.dat?raw';
import station from '../SFX/station.mp3?url';
import envStation from '../SFX/env-station.wav?url';
import envCity from '../SFX/env-city.wav?url';
import departure from '../SFX/departure.mp3?url';
import horn from '../SFX/Klaxon0.wav?url';
import secondary from '../SFX/Klaxon1.wav?url';
import openDoor from '../SFX/dooropn.wav?url';
import closeDoor from '../SFX/doorcls.wav?url';
import points from '../SFX/clack-medium.wav?url';
import points1 from '../SFX/clack-fast.wav?url';
import points2 from '../SFX/clack-slow.wav?url';
import pointRing from '../SFX/point-ring.wav?url';
import runCrawl from '../SFX/crawl.wav?url';
import runKnock from '../SFX/wheel-knock.wav?url';
import hornCC206 from '../SFX/horn-cc206.wav?url';
import semboyan41 from '../SFX/semboyan-41.wav?url';
import semboyan35 from '../SFX/semboyan-35.wav?url';
import hornKRL from '../SFX/horn-krl-reply.wav?url';
import powerCoach from '../SFX/power-coach.wav?url';
import singingRails from '../SFX/singing-rails.wav?url';
import flange from '../SFX/Flange0.wav?url';
import flange1 from '../SFX/Flange1.wav?url';
import flange2 from '../SFX/Flange2.wav?url';
import springL from '../SFX/SpringL.wav?url';
import springR from '../SFX/SpringR.wav?url';
import alarm from '../SFX/relay2.wav?url';
import idle from '../SFX/Loop.wav?url';
import run0 from '../SFX/Run0.wav?url';
import run2 from '../SFX/Run2.wav?url';
import run4 from '../SFX/Run4.wav?url';
import run6 from '../SFX/Run6.wav?url';
import motor0 from '../SFX/motor0.wav?url';
import motor1 from '../SFX/motor1.wav?url';
import motor2 from '../SFX/Motor2.wav?url';
import motor3 from '../SFX/motor3.wav?url';
import motor4 from '../SFX/motor4.wav?url';
import motor5 from '../SFX/motor5.wav?url';
import motor6 from '../SFX/motor6.wav?url';
import motor7 from '../SFX/motor7.wav?url';
import controller from '../SFX/mc.wav?url';
import off from '../SFX/mcoff.wav?url';
import apply from '../SFX/br+.wav?url';
import release from '../SFX/br-.wav?url';
import full from '../SFX/brmax.wav?url';
import brakeOff from '../SFX/broff.wav?url';
import air from '../SFX/Air.wav?url';
import airHigh from '../SFX/AirHigh.wav?url';
import airZero from '../SFX/AirZero.wav?url';
import airUp from '../SFX/AirUp.wav?url';
import cpStart from '../SFX/CpStart.wav?url';
import cpLoop from '../SFX/CpLoop.wav?url';
import cpEnd from '../SFX/CpEnd.wav?url';
import shoe from '../SFX/brake-shoe.wav?url';
import brakeStop from '../SFX/brake-stop.wav?url';
import forward from '../SFX/rev2.wav?url';
import reverse from '../SFX/rev.wav?url';
import pedalDown from '../SFX/pedal-down.wav?url';
import pedalUp from '../SFX/pedal-up.wav?url';
import pedalReset from '../SFX/relay.wav?url';
import passbyWhoosh from '../SFX/passby-whoosh.wav?url';
import passbyBody from '../SFX/passby-body.wav?url';
import crossingTetot from '../SFX/crossing-1-tetot.wav?url';
import crossingBell from '../SFX/crossing-2-bell.wav?url';
import crossingPulse from '../SFX/crossing-3-pulse.wav?url';
import ambCabin from '../SFX/amb-cabin.mp3?url';
import ambPlatform from '../SFX/amb-platform.mp3?url';
import dialog from '../SFX/ads/ad-krl-dialog.mp3?url';
import dataSpot from '../SFX/ads/ad-wifi-data.mp3?url';
import adKrlAccess from '../SFX/ads/ad-krl-access.mp3?url';
import adSarungAtlas from '../SFX/ads/ad-sarung-atlas.mp3?url';
import adWifiKrl from '../SFX/ads/ad-wifi-krl.mp3?url';
import lps from '../SFX/ads/ad-lps.mp3?url';
import grabBike from '../SFX/ads/ad-grabbike.mp3?url';
import qris from '../SFX/ads/ad-qris.mp3?url';
import goFood from '../SFX/ads/ad-gofood.mp3?url';
import shopee11 from '../SFX/ads/ad-shopee-11.mp3?url';
import film from '../SFX/ads/ad-film.mp3?url';
import bca from '../SFX/ads/ad-bca.mp3?url';
import shopee12 from '../SFX/ads/ad-shopee-12.mp3?url';

export const samples={
  crossingTetot,crossingBell,crossingPulse,
  station,envStation,envCity,ambCabin,ambPlatform,departure,horn,secondary,openDoor,closeDoor,idle,alarm,
  points,points1,points2,pointRing,runCrawl,runKnock,hornCC206,hornKRL,brakeStop,flange,flange1,flange2,springL,springR,
  airUp,cpStart,cpLoop,cpEnd,
  run0,run2,run4,run6,motor0,motor1,motor2,motor3,motor4,motor5,motor6,motor7,
  controller,off,apply,release,full,brakeOff,air,airHigh,airZero,shoe,forward,reverse,
  pedalDown,pedalUp,pedalReset,passbyWhoosh,passbyBody,powerCoach,singingRails,semboyan41,semboyan35,
};
export const ads={
  dialog,dataSpot,krlAccess:adKrlAccess,
  sarungAtlas:adSarungAtlas,
  wifiKrl:adWifiKrl,
  lps,grabBike,qris,goFood,shopee11,film,bca,shopee12,
} as const;
export type AdId=keyof typeof ads;
export const adList=Object.keys(ads) as readonly AdId[];
export const crossings={
  tetot:crossingTetot,
  bell:crossingBell,
  pulse:crossingPulse,
} as const;
export type CrossingVariant=keyof typeof crossings;
export type Clip=keyof typeof samples;

// The four tables skip sample 3. The mixer uses it for starting effort.
export const motors=[
  {index:0,id:'motor0',trim:.49},
  {index:1,id:'motor1',trim:.15},
  {index:2,id:'motor2',trim:.31},
  {index:4,id:'motor4',trim:.31},
  {index:5,id:'motor5',trim:.17},
  {index:6,id:'motor6',trim:.26},
  {index:7,id:'motor7',trim:.49},
] as const;

// Only the audio simulation uses these pressures (kPa) and rates (kPa/s).
function section(key:string){
  return trainData.split('#'+key)[1].split('#')[0].trim().split(/\r?\n/);
}
const [service,emergency,cutIn,cutOut]=section('PRESSURE').map(parseFloat);
const [fill,vent]=section('MOVE').slice(4,6).map(parseFloat);
export const airSpec={service,emergency,cutIn,cutOut,fill,vent};

// The four OpenBVE motor tables describe two simultaneous samples under
// traction (P) or braking (B), in steps of 0.2 km/h.
function motorTable(key:string){
  return section('MOTOR_'+key).map(row=>{
    const [index,pitch,volume]=row.split(',').map(Number);
    return {index,rate:pitch/100,level:Math.pow(volume/128,.25)};
  });
}
export const traction=[motorTable('P1'),motorTable('P2')];
export const braking=[motorTable('B1'),motorTable('B2')];
