const zipInput=document.getElementById('zipFile'),drop=document.getElementById('dropZone'),fileInfo=document.getElementById('fileInfo'),scan=document.getElementById('scanStatus'),checks=document.getElementById('checks'),badge=document.getElementById('checkBadge'),buildBtn=document.getElementById('buildBtn'),result=document.getElementById('result');
let uploadedZip=null,entries=null,hasIndex=false;
function safeText(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function showChecks(rows){checks.innerHTML=rows.map(([a,b,ok])=>`<div class="check-row"><span>${safeText(a)}</span><b class="${ok?'ok':'bad'}">${safeText(b)}</b></div>`).join('');}
async function inspect(file){uploadedZip=file;entries=null;hasIndex=false;result.classList.add('hidden');buildBtn.disabled=true;fileInfo.classList.remove('hidden');fileInfo.textContent=`${file.name} · ${(file.size/1024).toFixed(1)} KB`;scan.textContent='Reading ZIP contents…';
if(!window.JSZip){scan.textContent='Could not load ZIP library. Check your internet connection and reload.';return;}
try{const z=await JSZip.loadAsync(file);entries=Object.values(z.files).filter(x=>!x.dir);const paths=entries.map(x=>x.name.replace(/\\/g,'/'));hasIndex=paths.some(p=>p.toLowerCase()==='index.html'||p.toLowerCase().endsWith('/index.html'));const total=entries.length;showChecks([['ZIP file','Valid',true],['index.html',hasIndex?'Found':'Not found',hasIndex],['Project files',`${total} files`,total>0]]);badge.textContent=hasIndex?'READY':'CHECK REQUIRED';badge.className='badge '+(hasIndex?'ok':'');scan.textContent=hasIndex?'Project looks ready for packaging.':'index.html was not found at the ZIP root or in a nested folder. Please check your ZIP.';buildBtn.disabled=!hasIndex||total===0;}catch(e){scan.textContent='Unable to open this ZIP file. It may be damaged or password protected.';showChecks([['ZIP file','Invalid',false]]);}}
zipInput.addEventListener('change',e=>{if(e.target.files[0])inspect(e.target.files[0]);});
['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('drag');}));
['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('drag');}));
drop.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(f&&f.name.toLowerCase().endsWith('.zip'))inspect(f);else scan.textContent='Please drop a .zip file.';});
function validPackage(v){return /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*){1,}$/i.test(v);}
buildBtn.addEventListener('click',async()=>{const name=document.getElementById('appName').value.trim(),appId=document.getElementById('appId').value.trim(),version=document.getElementById('version').value.trim();if(!name||!validPackage(appId)){alert('Enter an app name and a valid package ID, e.g. com.example.myapp');return;}buildBtn.disabled=true;buildBtn.textContent='Preparing project…';
try{const out=new JSZip();let indexFound=false;for(const entry of entries){let path=entry.name.replace(/\\/g,'/');if(path.startsWith('__MACOSX/')||path.split('/').some(x=>x.startsWith('.')))continue;const data=await entry.async('uint8array');if(path.toLowerCase().endsWith('/index.html')){const parts=path.split('/');path=parts.slice(parts.indexOf(parts[parts.length-1])).join('/');}if(path.toLowerCase()==='index.html')indexFound=true;out.file('www/'+path,data);}
if(!indexFound)throw new Error('index.html must be at the project root or be moved to the root of the ZIP before building.');
out.file('package.json',JSON.stringify({name:'zip-to-apk-project',version:'1.0.0',private:true,scripts:{build:'echo "Web project ready"'}},null,2));
out.file('capacitor.config.json',JSON.stringify({appId,appName:name,webDir:'www',server:{androidScheme:'https'}},null,2));
out.file('.github/workflows/build-apk.yml',workflow);
out.file('README.md',readme(name,appId,version));
const blob=await out.generateAsync({type:'blob'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='android-build-project.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
result.classList.remove('hidden');result.innerHTML='<strong>Build project prepared.</strong><br>1. Extract this downloaded ZIP.<br>2. Upload all extracted files to a new GitHub repository.<br>3. Open the repository’s <b>Actions</b> tab and run “Build Android APK”.<br>4. Download the <b>debug-apk</b> artifact when the workflow finishes.<br><br><span class="muted">This is a real Android debug APK build workflow, not an APK rename. A GitHub account and internet connection are required.</span>';
}catch(e){alert(e.message);}finally{buildBtn.disabled=false;buildBtn.innerHTML='Prepare Build Project <span>→</span>'; }});
const workflow=`name: Build Android APK
on:
  workflow_dispatch:
  push:
    branches: [ main ]
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 20
      - name: Setup Java
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - name: Setup Android SDK
        uses: android-actions/setup-android@v3
      - name: Install Capacitor
        run: |
          npm install @capacitor/core @capacitor/cli @capacitor/android
          npx cap add android
          npx cap sync android
      - name: Build Debug APK
        run: |
          cd android
          chmod +x gradlew
          ./gradlew assembleDebug
      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
`;
function readme(n,id,v){return `# ${n} — Android Build Project

Generated by ZIP to APK Builder.

- App name: ${n}
- Package ID: ${id}
- Version label: ${v}
- Web files: www/
- Build: GitHub Actions / Capacitor / Android Gradle
- Output: installable debug APK for testing

## Build
1. Create a new GitHub repository.
2. Upload all files and folders from this project.
3. Open the Actions tab.
4. Select "Build Android APK" and run workflow, or push to main.
5. When complete, open the workflow run and download the debug-apk artifact.
6. Extract the artifact ZIP to get app-debug.apk.

## Important
This project builds an Android debug APK for testing. It is not a Play Store release APK. A production release needs a private signing keystore and secure GitHub Secrets. Keep your keystore and passwords private.

Your HTML project is packaged locally in www/. This builder does not upload your project to a third-party build server; GitHub receives it only when you upload this generated project.
`;}
