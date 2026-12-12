'use strict';
const fs=require('node:fs/promises'),sync=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const workflows=['portable-regression','preview','ios-build','unix-desktop','windows-acceptance','mobile-check'].map(file=>'.github/workflows/'+file+'.yml');
function selectRuns(runs,sha,version){
 return workflows.map(file=>{const matching=runs.filter(r=>r.path===file&&r.head_sha===sha&&r.head_branch==='release/v'+version&&r.event==='push').sort((a,b)=>b.id-a.id);const run=matching[0];if(!run||run.status!=='completed'||run.conclusion!=='success')throw Error('Successful exact-commit CI required: '+file);return run;});
}
function expectedNames(c){
 const targets=['Setup.exe','Web.zip','iOS-Simulator.zip','iOS-Source.zip'];
 for(const arch of ['x64','arm64'])targets.push('Linux-'+arch+'.deb','Linux-'+arch+'.tar.gz','macOS-'+arch+'.zip');
 return targets.map(suffix=>'ZTH-Design-Studio-'+c.version+'-'+suffix).sort();
}
async function digest(file){const hash=crypto.createHash('sha256');for await(const b of sync.createReadStream(file))hash.update(b);return hash.digest('hex');}
async function files(root){const out=[];for(const e of await fs.readdir(root,{withFileTypes:true})){const file=path.join(root,e.name);if(e.isSymbolicLink())throw Error('Artifact links refused');if(e.isDirectory())out.push(...await files(file));else if(e.isFile())out.push(file);else throw Error('Unexpected artifact entry');}return out;}
async function verifyChecksums(file){const lines=(await fs.readFile(file,'utf8')).replace(/^\uFEFF/,'').trim().split(/\r?\n/),seen=new Set();for(const line of lines){const m=line.match(/^([a-f0-9]{64})  ([^/\\]+)$/);if(!m||m[2]==='.'||m[2]==='..'||seen.has(m[2]))throw Error('Invalid package checksum inventory');seen.add(m[2]);if(await digest(path.join(path.dirname(file),m[2]))!==m[1])throw Error('Artifact checksum mismatch: '+m[2]);}return seen;}
async function publish(){
 const c={slug:'design-studio',name:'ZTH Design Studio',version:require('../package.json').version},repo=process.env.GITHUB_REPOSITORY,sha=process.env.GITHUB_SHA,tag=process.env.GITHUB_REF_NAME,token=process.env.GH_TOKEN;
 const known={'design-studio':'Zeruik/zth-design-studio',forge:'Zeruik/zth-studio-forge','screen-studio':'Zeruik/zth-screen-studio','studio-desk':'Zeruik/zth-studio-desk'};
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF_TYPE!=='tag'||repo!==known[c.slug]||process.env.GITHUB_ACTOR?.toLowerCase()!=='zeruik'||!/^[a-f0-9]{40}$/.test(sha||'')||tag!=='v'+c.version||!/^\d+\.\d+\.\d+$/.test(c.version)||!token)throw Error('Authorized matching release-tag context required');
 if(cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==sha)throw Error('Tag checkout mismatch');
 const api=async(route,{allow404=false,...options}={})=>{const response=await fetch('https://api.github.com'+route,{...options,headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+token,...options.headers}});if(allow404&&response.status===404)return null;if(!response.ok)throw Error('GitHub API status '+response.status+' for '+route);return response.json();};
 const metadata=await api('/repos/'+repo);if(metadata.full_name!==repo||metadata.owner?.login!=='Zeruik'||metadata.private||metadata.archived)throw Error('Unexpected repository identity or visibility');
 const runs=selectRuns((await api(`/repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`)).workflow_runs,sha,c.version);
 const latest=await api('/repos/'+repo+'/releases/latest',{allow404:true});if(latest&&latest.tag_name!==tag){const prior=latest.tag_name.match(/^v(\d+)\.(\d+)\.(\d+)$/);if(!prior)throw Error('Review the existing latest version before publication');const a=c.version.split('.').map(Number),b=prior.slice(1).map(Number);let greater=false;for(let i=0;i<3;i++){if(a[i]!==b[i]){greater=a[i]>b[i];break;}}if(!greater)throw Error('Candidate must advance the latest published version');}
 const ref=await api(`/repos/${repo}/git/ref/tags/${encodeURIComponent(tag)}`);let object=ref.object;if(object.type==='tag')object=(await api(`/repos/${repo}/git/tags/${object.sha}`)).object;if(object.type!=='commit'||object.sha!==sha)throw Error('Remote tag target mismatch');
 const out=path.resolve('out/publication');await fs.mkdir(path.dirname(out),{recursive:true});await fs.mkdir(out,{recursive:false});
 const download=(id,args)=>{const r=cp.spawnSync('gh',['run','download',String(id),'--repo',repo,...args],{encoding:'utf8',maxBuffer:4*1024*1024});if(r.status!==0)throw Error('Verified workflow artifact download failed for run '+id);};
 download(runs[1].id,['--pattern','ZTH-Design-Studio-*-candidate-'+sha,'--dir',path.join(out,'packages')]);
 download(runs[2].id,['--name','ZTH-Design-Studio-iOS-Simulator-'+sha,'--dir',path.join(out,'ios')]);
 download(runs[3].id,['--pattern','unix-*-'+sha,'--dir',path.join(out,'desktop')]);
 const all=await files(out),checksumFiles=all.filter(f=>f.endsWith('.sha256'));
 const binaries=all.filter(f=>/\.(?:zip|exe|deb|tar\.gz)$/.test(f)),names=binaries.map(f=>path.basename(f)).sort();
 if(JSON.stringify(names)!==JSON.stringify(expectedNames(c))||checksumFiles.length!==names.length)throw Error('Missing or unexpected package or checksum');
 for(const file of binaries){
  const checked=await verifyChecksums(file+'.sha256');
  if(checked.size!==1||!checked.has(path.basename(file)))throw Error('Incorrect checksum inventory for '+file);
 }
 const assets=[];for(const file of binaries)assets.push({file,name:path.basename(file),size:(await fs.stat(file)).size,sha256:await digest(file)});assets.sort((a,b)=>a.name.localeCompare(b.name));
 const sums=path.join(out,'SHA256SUMS.txt');await fs.writeFile(sums,assets.map(a=>a.sha256+'  '+a.name).join('\n')+'\n');assets.push({file:sums,name:'SHA256SUMS.txt',size:(await fs.stat(sums)).size,sha256:await digest(sums)});
 const body=`## ZTH Design Studio 5.1 · 批量编辑与多平台桌面版

- 在页面总览中选择「替换文案」，预览替换效果，再勾选需要更新的页面。支持整组撤销与重做。
- 批量导出支持页码和区间。输入 4,1-2 可以将第 4 页排在 PDF 最前面。
- Windows 升级前会短暂等待文件释放。升级前请导出 .zthpmsj 备份，关闭应用后沿用原安装位置。
- Apple 芯片与 Intel Mac 分别提供 macOS-arm64 / macOS-x64。使用临时签名，未经过 Apple 公证。Windows 安装器未商业签名。
- Linux x64 和 ARM64 各提供 DEB 与便携版。[银河麒麟和统信 UOS 兼容说明](https://github.com/Zeruik/zth-design-studio/blob/${tag}/docs/UNIX.md)。原生验证环境为 Ubuntu，麒麟和 UOS 只做了架构与运行库条件模拟。
- iOS 提供模拟器应用及可直接打开的 Xcode 工程，真机需要另行签名。没有手机实体设备验收。
- Web ZIP 通过 HTTPS 或本机静态服务使用。SHA256SUMS.txt 包含本次 CI 发布的十个文件。

Source commit: ${sha}

Verified exact-commit CI:
${runs.map(r=>'- '+r.html_url).join('\n')}
`;
 let release=await api(`/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,{allow404:true});if(release&&!release.body?.includes('Source commit: '+sha))throw Error('Existing release is not this verified candidate');
 if(!release)release=await api('/repos/'+repo+'/releases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tag_name:tag,target_commitish:sha,name:c.name+' '+c.version,draft:true,prerelease:false,body})});
 if(release.assets.some(a=>!assets.some(expected=>expected.name===a.name)))throw Error('Unknown existing assets must be reviewed');
 const verifyAsset=async(remote,expected)=>{if(remote.size!==expected.size)throw Error('Remote asset size mismatch: '+expected.name);if(remote.digest){if(remote.digest!=='sha256:'+expected.sha256)throw Error('Remote asset digest mismatch: '+expected.name);return;}const response=await fetch(`https://api.github.com/repos/${repo}/releases/assets/${remote.id}`,{headers:{Accept:'application/octet-stream',Authorization:'Bearer '+token}});if(!response.ok)throw Error('Asset verification download failed');const h=crypto.createHash('sha256');for await(const b of response.body)h.update(b);if(h.digest('hex')!==expected.sha256)throw Error('Downloaded asset mismatch');};
 for(const a of assets){let remote=release.assets.find(x=>x.name===a.name);if(!remote){if(!release.draft)throw Error('Published release assets must never be replaced');const url=new URL(release.upload_url.replace(/\{.*$/,''));if(url.origin!=='https://uploads.github.com')throw Error('Unexpected upload destination');url.searchParams.set('name',a.name);const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream','Content-Length':String(a.size)},body:sync.createReadStream(a.file),duplex:'half'});if(!response.ok)throw Error('Asset upload failed with status '+response.status);remote=await response.json();}await verifyAsset(remote,a);}
 if(release.draft)await api(`/repos/${repo}/releases/${release.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({draft:false,prerelease:false,make_latest:'true'})});
 const final=await api(`/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`);if(final.draft||final.assets.length!==assets.length)throw Error('Publication verification failed');for(const a of assets){const remote=final.assets.find(x=>x.name===a.name);if(!remote)throw Error('Published asset missing');await verifyAsset(remote,a);}console.log('Published and verified: '+final.html_url);
}
if(require.main===module)publish().catch(e=>{console.error(e.message);console.error('::error::'+String(e.message).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));process.exitCode=1;});
module.exports={selectRuns,expectedNames,verifyChecksums};
