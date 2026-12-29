// Run with node api/scripts/build-linked-gg.mjs. All dimensions are in pixels.
import sharp from 'sharp';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';

const root=fileURLToPath(new URL('../../',import.meta.url));
const web='web/assets/brand', android='android/app/src/main/res';
const ios='ios/GurukulGenius/Brand.xcassets';
const navy='#081A40', bronze='#A86A00', gold='#FFC542';
const g='M187 33 A108 108 0 1 0 217 90 H105 V131 H173 A66 66 0 1 1 157 63 Z';

function linked(dark,small){
  const gap=small?22:12;
  const book='M100 136 Q142 133 170 177 Q198 133 240 136 V159 Q202 157 170 194 Q138 157 100 159 Z';
  return `<defs>
    <mask id="left"><rect width="340" height="220" fill="white"/>
      <path d="${g}" stroke="black" stroke-width="${gap}" transform="translate(120)" fill="black" clip-path="url(#lower)"/>
    </mask>
    <clipPath id="lower"><rect x="-120" y="132" width="340" height="90"/></clipPath>
    <mask id="right"><rect width="340" height="220" fill="white"/>
      <path d="${g}" fill="black" stroke="black" stroke-width="${gap}" clip-path="url(#upper)"/>
    </mask>
    <clipPath id="upper"><rect width="340" height="134"/></clipPath>
    <mask id="pages"><rect width="340" height="220" fill="white"/>
      <path d="${book}" stroke="black" stroke-width="9"/></mask>
  </defs>
  <g ${small?'':'mask="url(#pages)"'}>
    <g mask="url(#right)"><path fill="${dark?gold:bronze}" transform="translate(120)" d="${g}"/></g>
    <path mask="url(#left)" fill="${dark?gold:navy}" d="${g}"/>
  </g>
  ${small?'':`<path fill="${dark?gold:bronze}" d="${book}"/>`}`;
}
async function png(name,size,dark=true,width=0.8,bg='',radius=0,small=false){
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="2048" height="2048">
    ${bg?`<rect width="1024" height="1024" rx="${radius}" fill="${bg}"/>`:''}
    <g transform="translate(512 512) scale(${width*1024/340}) translate(-170 -110)">${linked(dark,small)}</g>
  </svg>`;
  const file=join(root,name);
  await mkdir(dirname(file),{recursive:true});
  const image=sharp(Buffer.from(svg)).resize(size);
  if(bg&&!radius)image.removeAlpha();
  await image.png().toFile(file);
}
for(const size of [64,128,256,512])await png(web+'/logo-mark-'+size+'.png',size,false,.98);
await png(web+'/logo-full.png',1024,false,.98);
await png(web+'/logo-dark.png',256,true,.98);
for(const size of [16,32])await png(web+'/favicon-'+size+'x'+size+'.png',size,true,.92,navy,200,true);
for(const size of [192,512])await png(web+'/android-chrome-'+size+'x'+size+'.png',size,true,.8,navy);
await png(web+'/apple-touch-icon.png',180,true,.8,navy);
await png(android+'/drawable/ic_launcher.png',512,true,.76,navy,210);
await png(android+'/drawable/ic_launcher_round.png',512,true,.76,navy,512);
await png(android+'/drawable-xxxhdpi/gg_foreground.png',432,true,.56);

async function catalog(folder,data){
  const path=join(root,ios,folder);
  await mkdir(path,{recursive:true});
  await writeFile(join(path,'Contents.json'),JSON.stringify({...data,info:{author:'xcode',version:1}},null,2)+'\n');
}
await catalog('',{});
await png(ios+'/AppIcon.appiconset/LinkedGG.png',1024,true,.8,navy);
await catalog('AppIcon.appiconset',{images:[{idiom:'universal',platform:'ios',size:'1024x1024',filename:'LinkedGG.png'}]});
const images=[],colors=[];
for(const dark of [false,true]){
  const qualifier=dark?'-night':'';
  await png(android+'/drawable'+qualifier+'-xxxhdpi/gg_splash.png',768,dark,.8);
  await png(android+'/drawable'+qualifier+'-xxxhdpi/gg_system_splash.png',1152,dark,.54);
  const variant={idiom:'universal',...(dark?{appearances:[{appearance:'luminosity',value:'dark'}]}:{})};
  colors.push({...variant,color:{'color-space':'srgb',components:{alpha:'1.000',red:dark?'0x08':'0xFF',green:dark?'0x1A':'0xFF',blue:dark?'0x40':'0xFF'}}});
  for(const scale of [1,2,3]){
    const filename='Launch'+qualifier+'@'+scale+'x.png';
    await png(ios+'/LaunchMark.imageset/'+filename,192*scale,dark,.8);
    images.push({...variant,scale:scale+'x',filename});
  }
}
await catalog('LaunchMark.imageset',{images});
await catalog('LaunchBackground.colorset',{colors});
