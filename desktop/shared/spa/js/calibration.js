/** calibration.js — Camera calibration, scan mode, tracking, point cloud. Extracted from app.js Phase 3. */
// ── Scan mode + Calibration + Tracking + Point Cloud ──────────────────────
// ── Scan mode — detect stage objects via camera ───────────────────────
var _scanGhosts=[];  // [{label,confidence,x,y,z,w,h,pixelBox}]
var _scanBusy=false;

function _layScanUpdateBtn(){
  var btn=document.getElementById('btn-lay-scan');
  if(!btn)return;
  var hasCam=(_fixtures||[]).some(function(f){return f.fixtureType==='camera'&&f.positioned;});
  btn.style.display=hasCam?'flex':'none';
}

function _layScan(){
  if(_scanBusy)return;
  var cam=(_fixtures||[]).filter(function(f){return f.fixtureType==='camera'&&f.positioned;})[0];
  if(!cam){document.getElementById('hs').textContent='No positioned camera fixture';return;}
  _scanBusy=true;
  var btn=document.getElementById('btn-lay-scan');
  if(btn){btn.style.background='#7c3aed';btn.title='Scanning...';}
  document.getElementById('hs').textContent='Scanning for objects...';
  ra('POST','/api/cameras/'+cam.id+'/scan',{threshold:0.4,resolution:320},function(r){
    _scanBusy=false;
    if(btn){btn.style.background='#4c1d95';btn.title='Scan for objects (camera)';}
    if(!r||!r.ok){
      document.getElementById('hs').textContent='Scan failed: '+(r&&r.err||'unknown');
      return;
    }
    _scanGhosts=r.detections||[];
    if(!_scanGhosts.length){
      document.getElementById('hs').textContent='No objects detected';
      drawLayout();return;
    }
    document.getElementById('hs').textContent=_scanGhosts.length+' object(s) detected — double-click to accept, right-click to dismiss';
    s3dLoadChildren();
    if(_s3d.inited)_s3dRenderGhosts();
  });
}

function _layScanAccept(idx){
  var g=_scanGhosts[idx];
  if(!g)return;
  ra('POST','/api/objects',{
    name:g.label,
    objectType:'prop',
    mobility:'static',
    color:'#22d3ee',
    opacity:20,
    transform:{pos:[g.x,0,g.z],rot:[0,0,0],scale:[g.w,g.h,100]}
  },function(r){
    if(r&&r.ok){
      _scanGhosts.splice(idx,1);
      loadObjects(function(){
        s3dLoadChildren();
        if(_s3d.inited)_s3dRenderGhosts();
      });
      document.getElementById('hs').textContent='Added "'+g.label+'" to stage';
    }
  });
}

function _layScanDismiss(idx){
  _scanGhosts.splice(idx,1);
  document.getElementById('hs').textContent=_scanGhosts.length?_scanGhosts.length+' remaining':'All dismissed';
  if(_s3d.inited)_s3dRenderGhosts();
}

function _layScanDismissAll(){
  _scanGhosts=[];
  document.getElementById('hs').textContent='Scan results cleared';
  if(_s3d.inited)_s3dRenderGhosts();
}

// ── Calibration wizard ────────────────────────────────────────────────
var _calState=null;  // {camId, step, fixtures, detected}

function _calWizardStart(camId){
  ra('POST','/api/cameras/'+camId+'/calibrate/start',{},function(r){
    if(!r||!r.ok){
      document.getElementById('hs').textContent='Calibration failed: '+(r&&r.err||'unknown');
      return;
    }
    _calState={camId:camId,step:0,fixtures:r.fixtures||[],detected:[]};
    _calWizardShow();
  });
}

function _calWizardShow(){
  var s=_calState;if(!s)return;
  var h='<div style="min-width:400px">';
  h+='<p style="color:#94a3b8;font-size:.85em;margin-bottom:.8em">Click each reference fixture on the camera image to map pixel \u2192 stage coordinates.</p>';
  // Progress
  h+='<div class="prog-bar" style="height:8px;margin-bottom:.6em"><div class="prog-fill" style="width:'+Math.round(s.detected.length/s.fixtures.length*100)+'%;transition:width .3s"></div></div>';
  h+='<div style="font-size:.82em;color:#64748b;margin-bottom:.5em">'+s.detected.length+' / '+s.fixtures.length+' reference points</div>';
  // Fixture list
  h+='<div style="max-height:200px;overflow-y:auto;margin-bottom:.6em">';
  s.fixtures.forEach(function(f,i){
    var done=s.detected.some(function(d){return d.fixtureId===f.id;});
    var isCurrent=!done&&s.detected.length===i;
    h+='<div style="padding:.3em .5em;border-radius:4px;margin-bottom:.2em;font-size:.85em;'
      +(done?'background:#065f46;color:#34d399':isCurrent?'background:#1e3a5f;color:#93c5fd;border:1px solid #3b82f6':'color:#64748b')
      +'">'
      +(done?'\u2713 ':isCurrent?'\u25b6 ':'\u2022 ')
      +f.name+' <span style="font-size:.75em;opacity:.7">('+f.x+', '+f.z+' mm)</span>'
      +'</div>';
  });
  h+='</div>';
  // Current step: show snapshot with click-to-mark
  var nextRef=null;
  for(var i=0;i<s.fixtures.length;i++){
    if(!s.detected.some(function(d){return d.fixtureId===s.fixtures[i].id;})){
      nextRef=s.fixtures[i];break;
    }
  }
  if(nextRef){
    h+='<div style="margin-bottom:.5em;font-size:.85em;color:#22d3ee">Click on <strong>'+escapeHtml(nextRef.name)+'</strong> in the image below:</div>';
    h+='<div style="position:relative;cursor:crosshair" id="cal-snap-wrap">';
    h+='<img id="cal-snap" style="width:100%;border-radius:4px;border:1px solid #334155;display:none" onclick="_calClickSnap(event,'+nextRef.id+')">';
    h+='<canvas id="cal-marks" style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none"></canvas>';
    h+='</div>';
    h+='<div id="cal-snap-msg" style="font-size:.82em;color:#64748b;margin-top:.3em">Loading snapshot...</div>';
  }
  // Buttons
  h+='<div style="display:flex;gap:.5em;margin-top:.8em;flex-wrap:wrap">';
  if(s.detected.length>=3){
    h+='<button class="btn btn-on" onclick="_calCompute()">Compute Calibration</button>';
  }
  h+='<button class="btn btn-off" onclick="_calState=null;closeModal()">Cancel</button>';
  h+='</div>';
  h+='</div>';
  document.getElementById('modal-title').textContent='Camera Calibration';
  document.getElementById('modal-body').innerHTML=h;
  document.getElementById('modal').style.display='block';
  // Load snapshot
  if(nextRef)_calLoadSnap();
}

function _calLoadSnap(){
  var s=_calState;if(!s)return;
  var img=document.getElementById('cal-snap');
  var msg=document.getElementById('cal-snap-msg');
  var x=new XMLHttpRequest();
  // Find the camera fixture to get IP
  var camFix=(_fixtures||[]).filter(function(f){return f.id===s.camId;})[0];
  if(!camFix||!camFix.cameraIp){if(msg)msg.textContent='Camera not found';return;}
  x.open('GET','/api/cameras/'+s.camId+'/snapshot');
  x.responseType='blob';
  x.onload=function(){
    if(x.status===200&&x.response){
      img.src=URL.createObjectURL(x.response);
      img.style.display='block';
      if(msg)msg.textContent='Click on the fixture location';
      _calDrawMarks();
    }else{if(msg)msg.textContent='Snapshot failed';}
  };
  x.onerror=function(){if(msg)msg.textContent='Connection failed';};
  x.send();
}

function _calClickSnap(e,fixId){
  var s=_calState;if(!s)return;
  var img=document.getElementById('cal-snap');if(!img)return;
  var rect=img.getBoundingClientRect();
  // Map click to actual pixel coords
  var scaleX=img.naturalWidth/rect.width;
  var scaleY=img.naturalHeight/rect.height;
  var px=Math.round((e.clientX-rect.left)*scaleX);
  var py=Math.round((e.clientY-rect.top)*scaleY);
  // Send to server
  ra('POST','/api/cameras/'+s.camId+'/calibrate/detect',
    {fixtureId:fixId,pixelX:px,pixelY:py},function(r){
    if(r&&r.ok){
      s.detected.push({fixtureId:fixId,px:px,py:py});
      _calWizardShow();  // Refresh wizard
    }
  });
}

function _calDrawMarks(){
  var s=_calState;if(!s)return;
  var img=document.getElementById('cal-snap');
  var cvs=document.getElementById('cal-marks');
  if(!img||!cvs)return;
  img.onload=function(){
    cvs.width=img.naturalWidth;cvs.height=img.naturalHeight;
    var ctx=cvs.getContext('2d');
    ctx.clearRect(0,0,cvs.width,cvs.height);
    s.detected.forEach(function(d){
      ctx.beginPath();ctx.arc(d.px,d.py,12,0,Math.PI*2);
      ctx.strokeStyle='#4ade80';ctx.lineWidth=3;ctx.stroke();
      ctx.beginPath();ctx.arc(d.px,d.py,3,0,Math.PI*2);
      ctx.fillStyle='#4ade80';ctx.fill();
    });
  };
  if(img.complete&&img.naturalWidth)img.onload();
}

function _calCompute(){
  var s=_calState;if(!s)return;
  ra('POST','/api/cameras/'+s.camId+'/calibrate/compute',{},function(r){
    if(!r||!r.ok){
      document.getElementById('hs').textContent='Calibration failed: '+(r&&r.err||'unknown');
      return;
    }
    var err=r.error||0;
    var h='<div style="text-align:center;padding:1em">';
    h+='<div style="font-size:2em;color:#4ade80;margin-bottom:.3em">\u2713</div>';
    h+='<div style="font-size:1.1em;color:#e2e8f0;margin-bottom:.5em">Calibration Complete</div>';
    h+='<div style="font-size:.9em;color:#94a3b8">Reprojection error: <strong style="color:'+(err<30?'#4ade80':err<100?'#fbbf24':'#f87171')+'">'+err.toFixed(1)+' mm</strong></div>';
    if(err>100)h+='<div style="font-size:.82em;color:#fbbf24;margin-top:.5em">\u26a0 High error — consider recalibrating with more reference points</div>';
    h+='<div style="margin-top:1em"><button class="btn btn-on" onclick="closeModal();_calState=null;loadLayout()">Done</button></div>';
    h+='</div>';
    document.getElementById('modal-title').textContent='Camera Calibration';
    document.getElementById('modal-body').innerHTML=h;
    // Update fixture locally
    (_fixtures||[]).forEach(function(f){if(f.id===s.camId)f.calibrated=true;});
    renderSidebar();
  });
}

// #713 B — `_rangeCalStart` family (~120 lines: rangeCalStart /
// Show / Step / Submit) deleted as dead code. No SPA callers; the
// wizard was superseded by profile-defined `panRange`/`tiltRange`.

// ── Unified mover calibration wizard ─────────────────────────────────
// #788 — manual jog-to-markers cal flow + state removed. The sphere model
// (#784/#785) makes the operator-aimed jog wizard obsolete; the only
// operator cal step left is Set Home + Movement Direction (handled by
// _setHomeOpen) plus the new _aimVerifyStart marker walk.

// ── Printable checkerboard + camera calibration status ───────────────

function _checkCamCalWarning(){
  var warn=document.getElementById('lay-cal-warn');if(!warn)return;
  var cams=(_fixtures||[]).filter(function(f){return f.fixtureType==='camera'&&f.cameraIp;});
  if(!cams.length){warn.style.display='none';return;}
  var uncal=0,checked=0;
  cams.forEach(function(f){
    var ip=f.cameraIp;
    var x=new XMLHttpRequest();
    x.open('GET','/api/cameras/'+f.id+'/intrinsic');
    x.timeout=3000;
    x.onload=function(){
      checked++;
      try{var r=JSON.parse(x.responseText);if(!r.calibrated)uncal++;}catch(e){uncal++;}
      if(checked>=cams.length){
        warn.style.display=uncal>0?'inline':'none';
        if(uncal>0)warn.textContent='\u26a0 '+uncal+' camera'+(uncal>1?'s':'')+' not lens-calibrated \u2192 Settings';
      }
    };
    x.onerror=function(){checked++;if(checked>=cams.length&&uncal>0){warn.style.display='inline';}};
    x.send();
  });
}

function _printAruco(){
  // Generate all 6 ArUco 4x4 markers in a single printable HTML page
  // ArUco DICT_4X4_50 — correct patterns extracted from OpenCV cv2.aruco
  var dict=[
    [1,0,1,1, 0,1,0,1, 0,0,1,1, 0,0,1,0],  // ID 0
    [0,0,0,0, 1,1,1,1, 1,0,0,1, 1,0,1,0],  // ID 1
    [0,0,1,1, 0,0,1,1, 0,0,1,0, 1,1,0,1],  // ID 2
    [1,0,0,1, 1,0,0,1, 0,1,0,0, 0,1,1,0],  // ID 3
    [0,1,0,1, 0,1,0,0, 1,0,0,1, 1,1,1,0],  // ID 4
    [0,1,1,1, 1,0,0,1, 1,1,0,0, 1,1,0,1],  // ID 5
  ];
  var sizeMm=150,sq=Math.round(sizeMm/6);
  // Build a single HTML page with all markers (one per printed page)
  var html='<!DOCTYPE html><html><head><title>SlyLED ArUco Markers</title><style>';
  html+='@page{size:letter;margin:15mm}body{font-family:sans-serif;margin:0}';
  html+='.marker{page-break-after:always;text-align:center;padding-top:15mm}';
  html+='.marker:last-child{page-break-after:auto}';
  html+='.hdr{font-size:11pt;color:#888;margin-bottom:10mm;letter-spacing:2px}';
  html+='svg{display:block;margin:0 auto}';
  html+='p{margin-top:8mm;font-size:14pt;color:#333}';
  html+='</style></head><body>';
  for(var mid=0;mid<dict.length;mid++){
    var bits=dict[mid];
    var gs=6,w=gs*sq,h=gs*sq;
    html+='<div class="marker">';
    html+='<div class="hdr">SLYLED</div>';
    html+='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">';
    html+='<rect width="'+w+'" height="'+h+'" fill="black"/>';
    for(var r=0;r<4;r++)for(var c=0;c<4;c++){
      if(bits[r*4+c]===1){
        html+='<rect x="'+((c+1)*sq)+'" y="'+((r+1)*sq)+'" width="'+sq+'" height="'+sq+'" fill="white"/>';
      }
    }
    html+='</svg>';
    html+='<p>ArUco 4x4 &mdash; ID '+mid+' &mdash; '+sizeMm+'mm &mdash; Print at 100% scale</p>';
    html+='</div>';
  }
  html+='</body></html>';
  // Store HTML for download
  window._arucoHtml=html;
  // Render in an iframe inside a modal — no popup blocker issues
  var mh='<div style="text-align:center;margin-bottom:.8em">';
  mh+='<button class="btn btn-on" onclick="document.getElementById(\'aruco-frame\').contentWindow.print()" style="font-size:1em;padding:.5em 1.5em">Print All Markers</button>';
  mh+=' <button class="btn" onclick="_downloadAruco()" style="font-size:.85em;background:#334;color:#ccc">Download HTML</button>';
  mh+='</div>';
  mh+='<iframe id="aruco-frame" srcdoc="'+html.replace(/"/g,'&quot;')+'" style="width:100%;height:400px;border:1px solid #334;background:#fff;border-radius:4px"></iframe>';
  document.getElementById('modal-title').textContent='SlyLED ArUco Markers (6 pages)';
  document.getElementById('modal-body').innerHTML=mh;
  document.getElementById('modal').style.display='block';
  document.getElementById('hs').textContent='ArUco markers ready — click Print to send to printer';
}
function _downloadAruco(){
  if(!window._arucoHtml)return;
  var blob=new Blob([window._arucoHtml],{type:'text/html'});
  var a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='slyled-aruco-markers.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}

function _printCheckerboard(){
  // Generate a 7x10 checkerboard SVG and open in new tab for printing
  var cols=10,rows=7,sq=25; // 25mm squares
  var w=cols*sq,h=rows*sq;
  var svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">';
  svg+='<rect width="'+w+'" height="'+h+'" fill="white"/>';
  for(var r=0;r<rows;r++)for(var c=0;c<cols;c++){
    if((r+c)%2===0)svg+='<rect x="'+(c*sq)+'" y="'+(r*sq)+'" width="'+sq+'" height="'+sq+'" fill="black"/>';
  }
  svg+='<text x="'+w/2+'" y="'+(h+8)+'" text-anchor="middle" font-size="3" fill="#666">SlyLED Calibration Pattern — '+cols+'x'+rows+' squares, '+sq+'mm each — Print at 100% scale</text>';
  svg+='</svg>';
  var blob=new Blob([svg],{type:'image/svg+xml'});
  var url=URL.createObjectURL(blob);
  var win=window.open(url,'_blank');
  if(win)win.print();
}

// ── Intrinsic calibration wizard (6-step) ───────────────────────────
var _calWiz={step:1,cameras:[],captures:0,captureLog:[],results:{},markersPlaced:false,stageMap:{},_refreshTimer:null};
var _calWizMinCaptures=5;

function _loadCamCalStatus(){
  // Ensure fixtures are loaded before populating camera list
  if(!_fixtures||!_fixtures.length){
    ra('GET','/api/fixtures',null,function(fx){
      if(fx&&fx.length){_fixtures=fx;_loadCamCalStatus();}
      else{_calWizRender();}
    });
    return;
  }
  var cams=_fixtures.filter(function(f){return f.fixtureType==='camera';});
  _calWiz.cameras=cams.map(function(f){
    var existing=null;
    _calWiz.cameras.forEach(function(c){if(c.id===f.id)existing=c;});
    return{id:f.id,name:f.name,ip:f.cameraIp||'',camIdx:f.cameraIdx||0,
      selected:existing?existing.selected:!!f.cameraIp,
      calibrated:existing?existing.calibrated:false,
      rmsError:existing?existing.rmsError:null};
  });
  // Check calibration status from each camera node
  _calWiz.cameras.forEach(function(cam){
    if(!cam.ip)return;
    var x=new XMLHttpRequest();
    x.open('GET','/api/cameras/'+cam.id+'/intrinsic');
    x.timeout=5000;
    x.onload=function(){
      try{
        var r=JSON.parse(x.responseText);
        cam.calibrated=!!r.calibrated;
        cam.rmsError=r.calibrated?parseFloat(r.rmsError):null;
        _calWizRender();
      }catch(e){}
    };
    x.send();
  });
  _calWizRender();
}

function _calWizStart(){
  _calWiz.step=1;_calWiz.captures=0;_calWiz.captureLog=[];
  _calWiz.results={};_calWiz.markersPlaced=false;_calWiz.stageMap={};
  showTab('settings');_setSection('cameras');
  _loadCamCalStatus();
}


// Q13-P3 — camera-health dashboard. Composes the calibration-status
// endpoint (tier / rms / marker count / timestamp) for every camera
// into an inline panel below the fixtures list. Toggles open/closed.
var _camHealthOpen=false;
function showCameraHealth(){
  var panel=document.getElementById('cam-health-panel');
  if(!panel){
    // First call — inject container below the fixtures panel.
    var parent=(document.getElementById('lay-fixtures')||document.body).parentNode;
    panel=document.createElement('div');
    panel.id='cam-health-panel';
    panel.style.cssText='margin-top:.6em;padding:.5em;border:1px solid #1e293b;border-radius:6px;background:#0f172a;display:none';
    parent.appendChild(panel);
  }
  _camHealthOpen=!_camHealthOpen;
  if(!_camHealthOpen){panel.style.display='none';return;}
  panel.style.display='block';
  var cams=(_fixtures||[]).filter(function(f){return f.fixtureType==='camera';});
  if(!cams.length){
    panel.innerHTML='<p style="color:#94a3b8;font-size:.82em">No cameras registered yet.</p>';
    return;
  }
  var h='<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.4em">'
    +'<b style="color:#cbd5e1;font-size:.82em">Camera Health</b>'
    +'<button class="btn" onclick="showCameraHealth()" style="font-size:.7em;padding:.1em .4em">Close</button></div>';
  h+='<div style="font-size:.75em;color:#94a3b8;margin-bottom:.4em">Per-camera cal tier and fit quality. Run stage-map to update.</div>';
  h+='<table class="tbl" style="width:100%;font-size:.78em"><tr>'
    +'<th>Camera</th><th>Tier</th><th>Markers</th><th>RMS (px)</th>'
    +'<th>Intrinsics</th><th>Pos</th><th>Last Cal</th><th></th></tr>';
  cams.forEach(function(cam){
    h+='<tr id="camhealth-row-'+cam.id+'"><td>'+escapeHtml(cam.name||('cam '+cam.id))+'</td>'
      +'<td colspan="7" style="color:#64748b">loading...</td></tr>';
  });
  h+='</table>';
  panel.innerHTML=h;
  // Populate each row async via /api/cameras/<fid>/calibration-status.
  cams.forEach(function(cam){
    ra('GET','/api/cameras/'+cam.id+'/calibration-status',null,function(r){
      var row=document.getElementById('camhealth-row-'+cam.id);
      if(!row)return;
      if(!r||!r.ok){
        row.innerHTML='<td>'+escapeHtml(cam.name||('cam '+cam.id))+'</td>'
          +'<td colspan="7" style="color:#f87171">'+escapeHtml((r&&r.err)||'query failed')+'</td>';
        return;
      }
      var tierBg = r.tier==='homography'?'#065f46':r.tier==='fov-projection'?'#78350f':'#7f1d1d';
      var tierFg = r.tier==='homography'?'#34d399':r.tier==='fov-projection'?'#fbbf24':'#fca5a5';
      var tierBadge = '<span style="background:'+tierBg+';color:'+tierFg+';padding:1px 6px;border-radius:3px;font-size:.75em;text-transform:uppercase">'+escapeHtml(r.tier||'?')+'</span>';
      var rms = (r.rmsError!=null?parseFloat(r.rmsError).toFixed(2):'—');
      var rmsColor = r.rmsError!=null?(r.rmsError<2?'#4ade80':r.rmsError<10?'#fbbf24':'#f87171'):'#64748b';
      var markers = (r.markersMatched!=null?r.markersMatched:'—');
      var intr = r.intrinsicSource||'—';
      var intrColor = intr==='calibrated'?'#4ade80':'#fbbf24';
      var pos = r.hasPosition?'<span style="color:#4ade80">✓</span>':'<span style="color:#f87171">✗</span>';
      var ts = r.timestamp?(new Date(r.timestamp*1000)).toLocaleString():'—';
      // #619 / #597 — clear-cal actions. Two buttons in a row:
      //   * "H" drops the stage-map homography (after rig move / marker reseating).
      //   * "I" drops the camera-node intrinsic (before re-running Advanced Scan).
      var hBtn = r.calibrated
        ? '<button class="btn" onclick="clearCameraCal('+cam.id+')" '
          +'style="font-size:.7em;padding:.1em .35em;background:#7f1d1d;color:#fca5a5" '
          +'title="Clear this camera’s stage-map calibration. Re-run stage-map after a rig move or marker reseating.">Clear H</button>'
        : '';
      var iBtn = '<button class="btn" onclick="clearCameraIntrinsic('+cam.id+')" '
        +'style="font-size:.7em;padding:.1em .35em;background:#78350f;color:#fbbf24;margin-left:.25em" '
        +'title="Reset this camera’s saved intrinsic calibration. Forces the Advanced Scan wizard to re-capture.">Clear I</button>';
      var clearBtn = (hBtn || '—') + iBtn;
      row.innerHTML='<td>'+escapeHtml(cam.name||('cam '+cam.id))+'</td>'
        +'<td>'+tierBadge+'</td>'
        +'<td>'+markers+'</td>'
        +'<td style="color:'+rmsColor+';font-family:monospace">'+rms+'</td>'
        +'<td style="color:'+intrColor+';font-size:.8em">'+escapeHtml(intr)+'</td>'
        +'<td>'+pos+'</td>'
        +'<td style="font-size:.78em;color:#94a3b8">'+escapeHtml(ts)+'</td>'
        +'<td>'+clearBtn+'</td>';
    });
  });
}


// #619 — discard a camera's stage-map calibration so the operator can
// re-seed after a rig move without falling back to a whole-project
// factory reset. Refresh the panel afterward so the tier badge drops
// from H → FOV or RAW depending on what's left.
function clearCameraCal(fid){
  if(!confirm('Discard this cameras calibration? The operator will need to re-run stage-map before tracking is accurate again.'))return;
  ra('DELETE','/api/cameras/'+fid+'/calibration',null,function(r){
    if(r&&r.ok){
      // Reload fixtures so the H/FOV/RAW badge on the fixtures panel
      // reflects the new cal state, then re-open health to see the row.
      if(typeof loadFixtures==='function'){loadFixtures(function(){
        if(_camHealthOpen){_camHealthOpen=false;showCameraHealth();}
      });}else{
        if(_camHealthOpen){_camHealthOpen=false;showCameraHealth();}
      }
    }else{
      alert('Clear failed: '+((r&&r.err)||'unknown'));
    }
  });
}

// #597 — drop the camera nodes saved intrinsic calibration. Prompts
// before firing; the DELETE is proxied to the camera nodes
// /calibrate/intrinsic endpoint. Triggers an Advanced Scan re-capture
// next time the wizard runs.
function clearCameraIntrinsic(fid){
  if(!confirm('Reset this camera nodes intrinsic calibration? The Advanced Scan wizard will need to re-capture before stereo triangulation works again.'))return;
  ra('DELETE','/api/cameras/'+fid+'/intrinsic',null,function(r){
    if(r&&(r.ok||r.removed)){
      if(_camHealthOpen){_camHealthOpen=false;showCameraHealth();}
      alert('Intrinsic calibration cleared on camera.');
    }else{
      alert('Clear failed: '+((r&&r.err)||'unknown'));
    }
  });
}

function _calWizNext(){
  if(_calWiz.step<6)_calWiz.step++;
  if(_calWiz.step===4){
    // Reset ArUco frames on all selected cameras
    _calWiz.captures=0;_calWiz.captureLog=[];
    _calWiz.cameras.forEach(function(cam){
      if(!cam.selected||!cam.ip)return;
      ra('POST','/api/cameras/'+cam.id+'/aruco/reset',{});
    });
  }
  if(_calWiz.step===5)_calWizCompute();
  _calWizRender();
}

function _calWizBack(){
  if(_calWiz._refreshTimer){clearInterval(_calWiz._refreshTimer);_calWiz._refreshTimer=null;}
  if(_calWiz.step>1)_calWiz.step--;
  _calWizRender();
}

function _calWizReset(){
  if(_calWiz._refreshTimer){clearInterval(_calWiz._refreshTimer);_calWiz._refreshTimer=null;}
  _calWiz.step=1;_calWiz.captures=0;_calWiz.captureLog=[];
  _calWiz.results={};_calWiz.markersPlaced=false;_calWiz.stageMap={};
  _calWizRender();
}

function _calWizRender(){
  var el=document.getElementById('cam-cal-wizard');if(!el)return;
  var w=_calWiz,h='';
  // Print button — always visible at top regardless of step
  h+='<div style="display:flex;gap:.5em;align-items:center;margin-bottom:.8em;padding:.5em;background:#0c1a2a;border-radius:6px;border:1px solid #1e293b">';
  h+='<button class="btn btn-on" onclick="_printAruco()" style="font-size:.82em">Print ArUco Markers</button>';
  h+='<span style="font-size:.75em;color:#64748b">Print before starting — each marker has its ID printed below the pattern</span>';
  h+='</div>';
  // Step indicator bar
  h+='<div style="display:flex;gap:.3em;margin-bottom:1.2em;align-items:center">';
  for(var si=1;si<=6;si++){
    var active=si===w.step,done=si<w.step;
    var labels=['Select','Print','Stage Map','Capture','Compute','Done'];
    h+='<div style="flex:1;text-align:center">';
    h+='<div style="height:4px;background:'+(done?'#22d3ee':active?'#3b82f6':'#1e293b')+';border-radius:2px;margin-bottom:.3em"></div>';
    h+='<span style="font-size:.7em;color:'+(active?'#e2e8f0':done?'#22d3ee':'#475569')+';font-family:Space Grotesk;font-weight:600;letter-spacing:.06em;text-transform:uppercase">'+labels[si-1]+'</span>';
    h+='</div>';
  }
  h+='</div>';

  if(w.step===1)h+=_calWizStep1();
  else if(w.step===2)h+=_calWizStep2();
  else if(w.step===3)h+=_calWizStep3();
  else if(w.step===4)h+=_calWizStep4();
  else if(w.step===5)h+=_calWizStep5();
  else if(w.step===6)h+=_calWizStep6();
  el.innerHTML=h;

  // Start snapshot refresh timer for steps 3 (stage map) and 4 (capture)
  if(w.step===3||w.step===4){
    if(w._refreshTimer)clearInterval(w._refreshTimer);
    w._refreshTimer=setInterval(function(){_calWizRefreshPreviews();},2500);
    setTimeout(function(){_calWizRefreshPreviews();},200);
  }else{
    if(w._refreshTimer){clearInterval(w._refreshTimer);w._refreshTimer=null;}
  }
}

function _calWizStep1(){
  var w=_calWiz,h='';
  h+='<div class="card" style="max-width:640px">';
  h+='<div class="card-title">Step 1: Select Cameras</div>';
  h+='<p style="font-size:.85em;color:#94a3b8;margin-bottom:.8em">Choose which cameras to calibrate. Calibrating the lens (intrinsics) corrects for distortion and provides accurate focal length data needed for point clouds and spatial mapping.</p>';
  if(!w.cameras.length){
    h+='<p style="color:#f59e0b;font-size:.85em">No cameras registered. Add cameras in the Setup tab first.</p>';
    h+='</div>';return h;
  }
  // Select All / Deselect All
  h+='<div style="margin-bottom:.6em;display:flex;gap:.4em">';
  h+='<button class="btn" onclick="_calWizSelectAll(true)" style="font-size:.75em;padding:.2em .6em;background:#1e3a5f;color:#93c5fd">Select All</button>';
  h+='<button class="btn" onclick="_calWizSelectAll(false)" style="font-size:.75em;padding:.2em .6em;background:#1e293b;color:#64748b">Deselect All</button>';
  h+='</div>';
  // Camera list
  w.cameras.forEach(function(cam,i){
    var checked=cam.selected?'checked':'';
    var statusHtml='';
    if(cam.calibrated&&cam.rmsError!==null){
      statusHtml='<span style="color:#4ade80;font-size:.78em">\u2713 RMS='+cam.rmsError.toFixed(2)+'px</span>';
    }else if(cam.calibrated){
      statusHtml='<span style="color:#4ade80;font-size:.78em">\u2713 Calibrated</span>';
    }else{
      statusHtml='<span style="color:#94a3b8;font-size:.78em">Lens not calibrated yet</span>';
    }
    if(!cam.ip)statusHtml='<span style="color:#555;font-size:.78em">No IP — re-register in Setup tab</span>';
    h+='<div style="display:flex;align-items:center;gap:.6em;padding:.4em .5em;border-radius:4px;margin-bottom:.3em;background:'+(cam.selected?'rgba(34,211,238,.06)':'transparent')+';border:1px solid '+(cam.selected?'rgba(34,211,238,.15)':'rgba(51,65,85,.2)')+'">';
    h+='<input type="checkbox" id="calwiz-cam-'+i+'" '+checked+' onchange="_calWizToggleCam('+i+',this.checked)" style="accent-color:#22d3ee">';
    h+='<div style="flex:1"><div style="font-size:.85em;color:#e2e8f0">'+escapeHtml(cam.name)+'</div>';
    h+='<div style="font-size:.72em;color:#64748b">'+escapeHtml(cam.ip||'no IP')+(cam.camIdx?' cam'+cam.camIdx:'')+'</div></div>';
    h+=statusHtml;
    h+='</div>';
  });
  // Navigation
  var selCount=w.cameras.filter(function(c){return c.selected&&c.ip;}).length;
  h+='<div style="display:flex;justify-content:flex-end;gap:.4em;margin-top:.8em">';
  h+='<button class="btn btn-on" onclick="_calWizNext()"'+(selCount===0?' disabled':'')+' style="'+(selCount===0?'opacity:.5;cursor:not-allowed':'')+'">Next \u2192</button>';
  h+='</div></div>';
  return h;
}

function _calWizStep2(){
  var w=_calWiz,h='';
  h+='<div class="card" style="max-width:640px">';
  h+='<div class="card-title">Step 2: Prepare Markers</div>';
  h+='<p style="font-size:.85em;color:#94a3b8;margin-bottom:.8em">Print ArUco markers and place them within view of the selected cameras. The calibration process uses these markers to compute lens parameters.</p>';
  // Print buttons
  h+='<div style="display:flex;gap:.5em;flex-wrap:wrap;margin-bottom:1em">';
  h+='<button class="btn btn-on" onclick="_printAruco()" style="font-size:.85em">Print ArUco Markers</button>';
  h+='<button class="btn" onclick="_printCheckerboard()" style="font-size:.78em;padding:.3em .6em;background:#1e293b;color:#94a3b8">Print Checkerboard (close-range)</button>';
  h+='</div>';
  // Instructions card
  h+='<div style="background:rgba(34,211,238,.04);border:1px solid rgba(34,211,238,.12);border-radius:6px;padding:.8em 1em;margin-bottom:1em">';
  h+='<div style="font-size:.85em;color:#e2e8f0;margin-bottom:.5em;font-weight:600">Placement instructions:</div>';
  h+='<ul style="font-size:.82em;color:#94a3b8;margin-left:1.2em;line-height:1.8">';
  h+='<li>Print 6 markers, one per sheet (A4 or Letter)</li>';
  h+='<li>Tape to boxes, walls, or truss at <strong>different heights and angles</strong></li>';
  h+='<li>Place within camera view, at various distances (1m to 5m+)</li>';
  h+='<li>Markers should be flat, well-lit, and not crumpled</li>';
  h+='<li>Avoid placing all markers on the same plane</li>';
  h+='</ul></div>';
  // Diagram: ideal placement
  h+='<div style="background:#0a0f13;border:1px solid rgba(51,65,85,.3);border-radius:6px;padding:.8em;margin-bottom:1em;text-align:center">';
  h+='<svg width="280" height="120" viewBox="0 0 280 120" style="max-width:100%">';
  // Camera
  h+='<rect x="125" y="5" width="30" height="20" rx="3" fill="#334155" stroke="#64748b"/>';
  h+='<circle cx="140" cy="15" r="6" fill="#1e293b" stroke="#22d3ee"/>';
  h+='<text x="140" y="38" text-anchor="middle" fill="#64748b" font-size="8">Camera</text>';
  // FOV lines
  h+='<line x1="140" y1="25" x2="30" y2="110" stroke="#22d3ee" stroke-width="0.5" stroke-dasharray="3,3" opacity="0.4"/>';
  h+='<line x1="140" y1="25" x2="250" y2="110" stroke="#22d3ee" stroke-width="0.5" stroke-dasharray="3,3" opacity="0.4"/>';
  // Markers at different positions and angles
  h+='<rect x="40" y="55" width="18" height="18" rx="1" fill="none" stroke="#4ade80" transform="rotate(-10,49,64)"/><text x="49" y="84" text-anchor="middle" fill="#64748b" font-size="7">Low</text>';
  h+='<rect x="95" y="45" width="18" height="18" rx="1" fill="none" stroke="#4ade80"/><text x="104" y="74" text-anchor="middle" fill="#64748b" font-size="7">Mid</text>';
  h+='<rect x="165" y="40" width="18" height="18" rx="1" fill="none" stroke="#4ade80" transform="rotate(15,174,49)"/><text x="174" y="69" text-anchor="middle" fill="#64748b" font-size="7">Angled</text>';
  h+='<rect x="220" y="65" width="18" height="18" rx="1" fill="none" stroke="#4ade80" transform="rotate(-5,229,74)"/><text x="229" y="94" text-anchor="middle" fill="#64748b" font-size="7">Far</text>';
  h+='<rect x="60" y="90" width="18" height="18" rx="1" fill="none" stroke="#4ade80" transform="rotate(8,69,99)"/><text x="69" y="118" text-anchor="middle" fill="#64748b" font-size="7">Floor</text>';
  h+='<rect x="140" y="80" width="18" height="18" rx="1" fill="none" stroke="#4ade80" transform="rotate(-12,149,89)"/><text x="149" y="108" text-anchor="middle" fill="#64748b" font-size="7">Wall</text>';
  h+='</svg>';
  h+='<div style="font-size:.72em;color:#475569;margin-top:.3em">Place markers at varying heights, angles, and distances</div>';
  h+='</div>';
  // Confirmation checkbox
  h+='<div style="display:flex;align-items:center;gap:.5em;margin-bottom:.8em;padding:.5em;border-radius:4px;background:rgba(34,211,238,.04)">';
  h+='<input type="checkbox" id="calwiz-placed" onchange="_calWiz.markersPlaced=this.checked;_calWizRender()" style="accent-color:#22d3ee"'+(w.markersPlaced?' checked':'')+'>';
  h+='<label for="calwiz-placed" style="font-size:.85em;color:#e2e8f0;margin:0;cursor:pointer">I have placed the markers within camera view</label>';
  h+='</div>';
  // Navigation
  h+='<div style="display:flex;justify-content:space-between;gap:.4em;margin-top:.5em">';
  h+='<button class="btn" onclick="_calWizBack()" style="background:#1e293b;color:#94a3b8">\u2190 Back</button>';
  h+='<button class="btn btn-on" onclick="_calWizNext()"'+(w.markersPlaced?'':' disabled')+' style="'+(w.markersPlaced?'':'opacity:.5;cursor:not-allowed')+'">Next \u2192</button>';
  h+='</div></div>';
  return h;
}

function _calWizStep3(){
  var w=_calWiz,h='';
  var selCams=w.cameras.filter(function(c){return c.selected&&c.ip;});
  var hasResult=Object.keys(w.stageMap).length>0;
  h+='<div class="card" style="max-width:720px">';
  h+='<div class="card-title">Step 3: Stage Mapping</div>';
  h+='<p style="font-size:.85em;color:#94a3b8;margin-bottom:.8em">Place a printed ArUco marker (with ID visible) flat on the stage floor at a position you can measure. Enter the marker ID and its stage coordinates below.</p>';
  // Camera previews (auto-refreshing)
  h+='<div style="display:flex;flex-wrap:wrap;gap:.8em;margin-bottom:1em">';
  selCams.forEach(function(cam){
    h+='<div style="flex:1;min-width:200px;max-width:340px">';
    h+='<div style="font-size:.82em;color:#e2e8f0;margin-bottom:.3em;font-weight:600">'+escapeHtml(cam.name)+'</div>';
    h+='<div style="position:relative;background:#0a0f13;border:1px solid #334155;border-radius:4px;overflow:hidden;min-height:150px">';
    h+='<img id="calwiz-preview-'+cam.id+'" src="" style="width:100%;display:none;border-radius:4px" alt="Preview">';
    h+='<div id="calwiz-preview-msg-'+cam.id+'" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:.78em;color:#475569">Loading preview...</div>';
    h+='</div></div>';
  });
  h+='</div>';
  // Marker 1 inputs
  h+='<div style="background:rgba(34,211,238,.04);border:1px solid rgba(34,211,238,.12);border-radius:6px;padding:.8em 1em;margin-bottom:.8em">';
  h+='<div style="font-size:.85em;color:#e2e8f0;margin-bottom:.5em;font-weight:600">Marker 1</div>';
  h+='<div style="display:flex;gap:.8em;flex-wrap:wrap;align-items:end">';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">ID</label>';
  h+='<input id="sm-id1" type="number" min="0" max="5" value="0" style="width:60px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">X (mm from stage right)</label>';
  h+='<input id="sm-x1" type="number" value="0" style="width:100px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">Y (mm from back wall)</label>';
  h+='<input id="sm-y1" type="number" value="0" style="width:100px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">Z (mm from floor)</label>';
  h+='<input id="sm-z1" type="number" value="0" style="width:100px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='</div></div>';
  // Marker 2 (optional, collapsed)
  h+='<div style="margin-bottom:.8em">';
  h+='<details id="sm-marker2-details">';
  h+='<summary style="font-size:.82em;color:#22d3ee;cursor:pointer;margin-bottom:.5em">+ Add second marker (optional)</summary>';
  h+='<div style="background:rgba(34,211,238,.04);border:1px solid rgba(34,211,238,.12);border-radius:6px;padding:.8em 1em">';
  h+='<div style="font-size:.85em;color:#e2e8f0;margin-bottom:.5em;font-weight:600">Marker 2 (optional)</div>';
  h+='<div style="display:flex;gap:.8em;flex-wrap:wrap;align-items:end">';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">ID</label>';
  h+='<input id="sm-id2" type="number" min="0" max="5" value="" style="width:60px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">X (mm from stage right)</label>';
  h+='<input id="sm-x2" type="number" value="" style="width:100px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">Y (mm from back wall)</label>';
  h+='<input id="sm-y2" type="number" value="" style="width:100px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='<div><label style="font-size:.78em;color:#94a3b8;display:block;margin-bottom:.2em">Z (mm from floor)</label>';
  h+='<input id="sm-z2" type="number" value="" style="width:100px;background:#0f172a;border:1px solid #334155;color:#e2e8f0;padding:.3em .5em;border-radius:4px;font-size:.85em"></div>';
  h+='</div></div>';
  h+='</details></div>';
  // Compute button
  h+='<button class="btn btn-on" id="sm-compute-btn" onclick="_calWizComputeStageMap()" style="font-size:.9em;padding:.5em 1.5em;margin-bottom:.8em">Compute Stage Map</button>';
  // Result area
  h+='<div id="sm-result" style="margin-bottom:.8em">';
  if(hasResult){
    h+=_calWizStageMapResultHtml();
  }
  h+='</div>';
  // Navigation
  h+='<div style="display:flex;justify-content:space-between;gap:.4em;margin-top:.5em">';
  h+='<button class="btn" onclick="_calWizBack()" style="background:#1e293b;color:#94a3b8">\u2190 Back</button>';
  h+='<button class="btn btn-on" onclick="_calWizNext()" style="'+(hasResult?'':'opacity:.7')+'">Next \u2192</button>';
  h+='</div></div>';
  return h;
}

function _calWizComputeStageMap(){
  var btn=document.getElementById('sm-compute-btn');
  if(btn){btn.disabled=true;btn.textContent='Computing...';}
  var markers={};
  var id1El=document.getElementById('sm-id1');
  var x1El=document.getElementById('sm-x1');
  var y1El=document.getElementById('sm-y1');
  var z1El=document.getElementById('sm-z1');
  if(id1El&&x1El&&z1El&&id1El.value!==''){
    markers[id1El.value]={x:parseInt(x1El.value)||0,y:parseInt(y1El?y1El.value:0)||0,z:parseInt(z1El.value)||0};
  }
  // Optional second marker
  var id2El=document.getElementById('sm-id2');
  var x2El=document.getElementById('sm-x2');
  var y2El=document.getElementById('sm-y2');
  var z2El=document.getElementById('sm-z2');
  if(id2El&&id2El.value!==''){
    markers[id2El.value]={x:parseInt(x2El.value)||0,y:parseInt(y2El?y2El.value:0)||0,z:parseInt(z2El.value)||0};
  }
  if(Object.keys(markers).length===0){
    if(btn){btn.disabled=false;btn.textContent='Compute Stage Map';}
    var resEl=document.getElementById('sm-result');
    if(resEl)resEl.innerHTML='<div style="color:#f87171;font-size:.85em">Enter at least one marker ID and coordinates.</div>';
    return;
  }
  var selCams=_calWiz.cameras.filter(function(c){return c.selected&&c.ip;});
  var done=0,total=selCams.length;
  _calWiz.stageMap={};
  selCams.forEach(function(cam){
    ra('POST','/api/cameras/'+cam.id+'/stage-map',
      {markers:markers,markerSize:150},
      function(r){
        done++;
        if(r&&r.ok){
          _calWiz.stageMap[cam.id]={
            cameraPositionDiagnostic:r.cameraPositionDiagnostic||null,
            rmsError:r.rmsError!=null?parseFloat(r.rmsError):null,
            distances:r.distances||null,
            // #331 — surface which intrinsics path the solver used so
            // operators can tell a bogus pose from an FOV-estimate pose.
            intrinsicSource:r.intrinsicSource||'fov-estimate',
            markersMatched:r.markersMatched||0,
            markersUsed:Object.keys(markers).length
          };
        }else{
          _calWiz.stageMap[cam.id]={error:r&&r.err||'Stage map computation failed'};
        }
        if(done>=total){
          if(btn){btn.disabled=false;btn.textContent='Compute Stage Map';}
          var resEl=document.getElementById('sm-result');
          if(resEl)resEl.innerHTML=_calWizStageMapResultHtml();
        }
      });
  });
}

function _calWizStageMapResultHtml(){
  var h='';
  var selCams=_calWiz.cameras.filter(function(c){return c.selected&&c.ip;});
  h+='<div style="background:rgba(34,211,238,.04);border:1px solid rgba(34,211,238,.12);border-radius:6px;padding:.8em 1em">';
  h+='<div style="font-size:.85em;color:#e2e8f0;margin-bottom:.5em;font-weight:600">Stage Map Results</div>';
  h+='<div style="font-size:.72em;color:#fbbf24;margin-bottom:.3em">Diagnostic pose is from solvePnP on coplanar markers — not authoritative. Use layout position for real placement. Homography (RMS Error) is what downstream uses.</div>';
  h+='<table class="tbl" style="margin-bottom:.4em"><tr><th>Camera</th><th>PnP Diagnostic (mm)</th><th>RMS Error</th><th>Status</th></tr>';
  selCams.forEach(function(cam){
    var r=_calWiz.stageMap[cam.id];
    if(!r){
      h+='<tr><td>'+escapeHtml(cam.name)+'</td><td colspan="3" style="color:#64748b">Pending...</td></tr>';
      return;
    }
    if(r.error){
      h+='<tr><td>'+escapeHtml(cam.name)+'</td><td colspan="3" style="color:#f87171">'+escapeHtml(r.error)+'</td></tr>';
      return;
    }
    var pos=r.cameraPositionDiagnostic;
    var posStr=pos?'X:'+Math.round(pos.x)+' Y:'+Math.round(pos.y)+' Z:'+Math.round(pos.z):'N/A';
    var rmsStr=r.rmsError!=null?r.rmsError.toFixed(2)+'px':'N/A';
    var rmsColor=r.rmsError!=null?(r.rmsError<2?'#4ade80':r.rmsError<5?'#fbbf24':'#f87171'):'#64748b';
    // #331 — warn when solvePnP was run with an FOV-estimate instead of
    // the proper calibrated intrinsics; that's the #1 cause of wild Z
    // values and the operator needs to see it next to the position.
    var srcLbl=r.intrinsicSource==='calibrated'
      ?' <span style="color:#4ade80;font-size:.72em" title="Used saved intrinsics from ArUco calibration">(cal)</span>'
      :' <span style="color:#fbbf24;font-size:.72em" title="No ArUco calibration found — used FOV nameplate estimate. Run calibration for accurate pose.">(est)</span>';
    h+='<tr><td>'+escapeHtml(cam.name)+'</td>';
    h+='<td style="font-family:monospace;font-size:.82em;color:#e2e8f0">'+posStr+srcLbl+'</td>';
    h+='<td style="color:'+rmsColor+'">'+rmsStr+'</td>';
    h+='<td style="color:#4ade80">OK</td></tr>';
  });
  h+='</table>';
  if(selCams.length>1){
    // Show inter-camera distances
    var camsWithPos=selCams.filter(function(c){var r=_calWiz.stageMap[c.id];return r&&r.cameraPositionDiagnostic&&!r.error;});
    if(camsWithPos.length>1){
      h+='<div style="font-size:.78em;color:#94a3b8;margin-top:.4em">Inter-camera distances: ';
      for(var i=0;i<camsWithPos.length;i++){
        for(var j=i+1;j<camsWithPos.length;j++){
          var p1=_calWiz.stageMap[camsWithPos[i].id].cameraPositionDiagnostic;
          var p2=_calWiz.stageMap[camsWithPos[j].id].cameraPositionDiagnostic;
          var dx=p1.x-p2.x,dy=p1.y-p2.y,dz=p1.z-p2.z;
          var dist=Math.sqrt(dx*dx+dy*dy+dz*dz);
          h+=escapeHtml(camsWithPos[i].name)+' \u2194 '+escapeHtml(camsWithPos[j].name)+': '+Math.round(dist)+'mm ';
        }
      }
      h+='</div>';
    }
  }
  h+='</div>';
  return h;
}

function _calWizStep4(){
  var w=_calWiz,h='';
  var selCams=w.cameras.filter(function(c){return c.selected&&c.ip;});
  var ready=w.captures>=_calWizMinCaptures;
  h+='<div class="card" style="max-width:720px">';
  h+='<div class="card-title">Step 4: Capture Frames</div>';
  h+='<p style="font-size:.85em;color:#94a3b8;margin-bottom:.6em">Capture images from each camera with markers visible. Move some markers between captures to improve coverage. Minimum '+_calWizMinCaptures+' captures required.</p>';
  // Progress bar
  var prog=Math.min(w.captures/_calWizMinCaptures*100,100);
  h+='<div style="display:flex;align-items:center;gap:.6em;margin-bottom:.8em">';
  h+='<div class="prog-bar" style="flex:1;height:8px"><div class="prog-fill" style="width:'+prog+'%"></div></div>';
  h+='<span style="font-size:.82em;color:'+(ready?'#4ade80':'#94a3b8')+'">Capture '+w.captures+' of '+_calWizMinCaptures+(w.captures>=_calWizMinCaptures?' (minimum met)':' (minimum '+_calWizMinCaptures+' required)')+'</span>';
  h+='</div>';
  // Camera previews
  h+='<div style="display:flex;flex-wrap:wrap;gap:.8em;margin-bottom:.8em">';
  selCams.forEach(function(cam){
    h+='<div style="flex:1;min-width:200px;max-width:340px">';
    h+='<div style="font-size:.82em;color:#e2e8f0;margin-bottom:.3em;font-weight:600">'+escapeHtml(cam.name)+'</div>';
    h+='<div style="position:relative;background:#0a0f13;border:1px solid #334155;border-radius:4px;overflow:hidden;min-height:150px">';
    h+='<img id="calwiz-preview-'+cam.id+'" src="" style="width:100%;display:none;border-radius:4px" alt="Preview">';
    h+='<div id="calwiz-preview-msg-'+cam.id+'" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:.78em;color:#475569">Loading preview...</div>';
    h+='</div>';
    h+='<div id="calwiz-cam-status-'+cam.id+'" style="font-size:.75em;color:#64748b;margin-top:.2em">Ready</div>';
    h+='</div>';
  });
  h+='</div>';
  // Capture button
  h+='<div style="display:flex;gap:.5em;align-items:center;margin-bottom:.6em">';
  h+='<button class="btn btn-on" id="calwiz-capture-btn" onclick="_calWizCapture()" style="flex:0 0 auto;font-size:.9em;padding:.5em 1.5em">Capture All Cameras</button>';
  if(w.captures>0&&w.captures<_calWizMinCaptures){
    h+='<span style="font-size:.82em;color:#fbbf24">Move some markers and capture again</span>';
  }
  h+='</div>';
  // Capture log
  if(w.captureLog.length){
    h+='<div style="max-height:140px;overflow-y:auto;border:1px solid rgba(51,65,85,.2);border-radius:4px;padding:.4em .6em;margin-bottom:.6em;font-size:.78em">';
    w.captureLog.forEach(function(entry){h+=entry;});
    h+='</div>';
  }
  // Navigation
  h+='<div style="display:flex;justify-content:space-between;gap:.4em;margin-top:.5em">';
  h+='<button class="btn" onclick="_calWizBack()" style="background:#1e293b;color:#94a3b8">\u2190 Back</button>';
  h+='<button class="btn btn-on" onclick="_calWizNext()"'+(ready?'':' disabled')+' style="'+(ready?'':'opacity:.5;cursor:not-allowed')+'">Compute Calibration \u2192</button>';
  h+='</div></div>';
  return h;
}

function _calWizStep5(){
  var w=_calWiz,h='';
  var selCams=w.cameras.filter(function(c){return c.selected&&c.ip;});
  var allDone=true,anyResult=false;
  selCams.forEach(function(c){var k=c.id;if(!w.results[k])allDone=false;else anyResult=true;});
  h+='<div class="card" style="max-width:720px">';
  h+='<div class="card-title">Step 5: Compute & Evaluate</div>';
  if(!allDone){
    h+='<div style="display:flex;align-items:center;gap:.6em;margin-bottom:1em;padding:.6em;background:rgba(59,130,246,.06);border-radius:4px">';
    h+='<div style="width:20px;height:20px;border:2px solid #3b82f6;border-top-color:transparent;border-radius:50%;animation:spin 1s linear infinite"></div>';
    h+='<span style="font-size:.85em;color:#93c5fd">Computing calibration for all cameras...</span>';
    h+='</div>';
    h+='<style>@keyframes spin{to{transform:rotate(360deg)}}</style>';
  }
  // Results table
  if(anyResult){
    h+='<table class="tbl" style="margin-bottom:.8em"><tr><th>Camera</th><th>RMS Error</th><th>fx</th><th>fy</th><th>fx/fy</th><th>Quality</th><th>Action</th></tr>';
    selCams.forEach(function(cam){
      var r=w.results[cam.id];
      if(!r){
        h+='<tr><td>'+escapeHtml(cam.name)+'</td><td colspan="6" style="color:#64748b">Computing...</td></tr>';
        return;
      }
      if(r.error){
        h+='<tr><td>'+escapeHtml(cam.name)+'</td><td colspan="5" style="color:#f66">'+escapeHtml(r.error)+'</td>';
        h+='<td><button class="btn" onclick="_calWizRecal('+cam.id+')" style="font-size:.72em;padding:.15em .4em;background:#7f1d1d;color:#fca5a5">Redo</button></td></tr>';
        return;
      }
      var qColor={'Excellent':'#4ade80','Good':'#22d3ee','Fair':'#fbbf24','Poor':'#f87171'};
      h+='<tr><td>'+escapeHtml(cam.name)+'</td>';
      h+='<td style="color:'+(r.rms<1.5?'#4ade80':r.rms<3?'#fbbf24':'#f87171')+'">'+r.rms.toFixed(3)+'px</td>';
      h+='<td>'+r.fx.toFixed(1)+'</td>';
      h+='<td>'+r.fy.toFixed(1)+'</td>';
      h+='<td style="color:'+(r.ratio>=0.95&&r.ratio<=1.05?'#4ade80':r.ratio>=0.9&&r.ratio<=1.1?'#fbbf24':'#f87171')+'">'+r.ratio.toFixed(3)+'</td>';
      h+='<td><span class="badge" style="background:'+(r.quality==='Excellent'?'#14532d':r.quality==='Good'?'#164e63':r.quality==='Fair'?'#78350f':'#7f1d1d')+';color:'+(qColor[r.quality]||'#888')+'">'+r.quality+'</span></td>';
      h+='<td>';
      if(!r.accepted){
        h+='<button class="btn btn-on" onclick="_calWizAccept('+cam.id+')" style="font-size:.72em;padding:.15em .4em">Accept</button> ';
        h+='<button class="btn" onclick="_calWizRecal('+cam.id+')" style="font-size:.72em;padding:.15em .4em;background:#1e293b;color:#94a3b8">Redo</button>';
      }else{
        h+='<span style="color:#4ade80;font-size:.82em">\u2713 Accepted</span>';
      }
      h+='</td></tr>';
    });
    h+='</table>';
    // Bulk actions
    var acceptableCount=0,acceptedCount=0;
    selCams.forEach(function(c){var r=w.results[c.id];if(r&&!r.error){acceptableCount++;if(r.accepted)acceptedCount++;}});
    if(acceptableCount>0&&acceptedCount<acceptableCount){
      h+='<div style="display:flex;gap:.4em;margin-bottom:.6em">';
      h+='<button class="btn btn-on" onclick="_calWizAcceptAll()" style="font-size:.82em">Accept All</button>';
      h+='</div>';
    }
  }
  // Navigation
  var allAccepted=true;
  selCams.forEach(function(c){var r=w.results[c.id];if(!r||(!r.accepted&&!r.error))allAccepted=false;});
  h+='<div style="display:flex;justify-content:space-between;gap:.4em;margin-top:.5em">';
  h+='<button class="btn" onclick="_calWizBack()" style="background:#1e293b;color:#94a3b8">\u2190 Back to Capture</button>';
  h+='<button class="btn btn-on" onclick="_calWizNext()"'+(allAccepted&&allDone?'':' disabled')+' style="'+(allAccepted&&allDone?'':'opacity:.5;cursor:not-allowed')+'">Finish \u2192</button>';
  h+='</div></div>';
  return h;
}

function _calWizStep6(){
  var w=_calWiz,h='';
  var selCams=w.cameras.filter(function(c){return c.selected&&c.ip;});
  var successCount=0;
  selCams.forEach(function(c){var r=w.results[c.id];if(r&&r.accepted)successCount++;});
  h+='<div class="card" style="max-width:640px;text-align:center">';
  h+='<div style="font-size:2.5em;margin-bottom:.2em">\u2713</div>';
  h+='<div class="card-title" style="font-size:1.1em;text-align:center">Calibration Complete</div>';
  h+='<p style="font-size:.9em;color:#94a3b8;margin-bottom:1em">'+successCount+' camera'+(successCount!==1?'s':'')+' calibrated successfully.</p>';
  // Summary table
  h+='<table class="tbl" style="margin:0 auto .8em;max-width:400px"><tr><th>Camera</th><th>Quality</th><th>RMS</th></tr>';
  selCams.forEach(function(cam){
    var r=w.results[cam.id];
    if(!r||r.error){
      h+='<tr><td>'+escapeHtml(cam.name)+'</td><td style="color:#f87171">Failed</td><td>-</td></tr>';
      return;
    }
    var qColor={'Excellent':'#4ade80','Good':'#22d3ee','Fair':'#fbbf24','Poor':'#f87171'};
    h+='<tr><td>'+escapeHtml(cam.name)+'</td>';
    h+='<td style="color:'+(qColor[r.quality]||'#888')+'">'+r.quality+'</td>';
    h+='<td>'+r.rms.toFixed(3)+'px</td></tr>';
  });
  h+='</table>';
  h+='<div style="font-size:.82em;color:#64748b;margin-bottom:1em;padding:.5em;background:rgba(34,211,238,.04);border-radius:4px">Calibration is saved on each camera node and will be used automatically for all point clouds and spatial mapping.</div>';
  h+='<button class="btn btn-on" onclick="_calWizReset()" style="font-size:.9em;padding:.5em 1.5em">Done</button>';
  h+='</div>';
  return h;
}

function _calWizSelectAll(val){
  _calWiz.cameras.forEach(function(c){if(c.ip)c.selected=val;});
  _calWizRender();
}

function _calWizToggleCam(idx,val){
  if(_calWiz.cameras[idx])_calWiz.cameras[idx].selected=val;
  _calWizRender();
}

function _calWizRefreshPreviews(){
  var selCams=_calWiz.cameras.filter(function(c){return c.selected&&c.ip;});
  selCams.forEach(function(cam){
    var img=document.getElementById('calwiz-preview-'+cam.id);
    var msg=document.getElementById('calwiz-preview-msg-'+cam.id);
    if(!img)return;
    var t=Date.now();
    var newImg=new Image();
    newImg.onload=function(){
      img.src=newImg.src;img.style.display='block';
      if(msg)msg.style.display='none';
    };
    newImg.onerror=function(){
      if(msg){msg.textContent='Camera offline';msg.style.display='block';}
    };
    newImg.src='http://'+cam.ip+':5000/snapshot?cam='+(cam.camIdx||0)+'&t='+t;
  });
}

function _calWizCapture(){
  var btn=document.getElementById('calwiz-capture-btn');
  if(btn){btn.disabled=true;btn.textContent='Capturing...';}
  var selCams=_calWiz.cameras.filter(function(c){return c.selected&&c.ip;});
  var done=0,total=selCams.length;
  _calWiz.captures++;
  /* Group cameras by IP so cameras on the same hardware node are captured
     serially (avoids USB bus contention), while different nodes run in parallel. */
  var groups={};
  selCams.forEach(function(cam){
    if(!groups[cam.ip])groups[cam.ip]=[];
    groups[cam.ip].push(cam);
  });
  function captureCam(cam,cb){
    var statusEl=document.getElementById('calwiz-cam-status-'+cam.id);
    if(statusEl)statusEl.innerHTML='<span style="color:#93c5fd">Capturing...</span>';
    ra('POST','/api/cameras/'+cam.id+'/aruco/capture',{},function(r){
      var entry='';
      if(!r||!r.ok){
        entry='<div style="color:#f66">Capture '+_calWiz.captures+' - '+escapeHtml(cam.name)+': Failed</div>';
        if(statusEl)statusEl.innerHTML='<span style="color:#f66">Capture failed</span>';
      }else{
        var cams=r.cameras||[r];
        cams.forEach(function(c){
          if(c.markersFound>0){
            entry='<div style="color:#4ade80">\u2713 Capture '+_calWiz.captures+' - '+escapeHtml(cam.name)+': '+c.markersFound+' markers (IDs: '+(c.ids||[]).join(',')+'), total frames: '+c.frameCount+'</div>';
            if(statusEl)statusEl.innerHTML='<span style="color:#4ade80">\u2713 '+c.frameCount+' frames, '+c.markersFound+' markers last</span>';
          }else{
            entry='<div style="color:#f59e0b">\u2717 Capture '+_calWiz.captures+' - '+escapeHtml(cam.name)+': No markers found</div>';
            if(statusEl)statusEl.innerHTML='<span style="color:#f59e0b">No markers found</span>';
          }
        });
      }
      _calWiz.captureLog.push(entry);
      done++;
      if(done>=total){
        if(btn){btn.disabled=false;btn.textContent='Capture All Cameras';}
        _calWizRender();
      }
      cb();
    });
  }
  /* Each IP group runs serially; different IP groups run in parallel */
  Object.keys(groups).forEach(function(ip){
    var camsOnNode=groups[ip];
    (function captureNext(idx){
      if(idx>=camsOnNode.length)return;
      captureCam(camsOnNode[idx],function(){captureNext(idx+1);});
    })(0);
  });
}

function _calWizCompute(){
  var selCams=_calWiz.cameras.filter(function(c){return c.selected&&c.ip;});
  selCams.forEach(function(cam){
    ra('POST','/api/cameras/'+cam.id+'/aruco/compute',{markerSize:150},function(r){
      if(!r||!r.ok){
        _calWiz.results[cam.id]={error:r&&r.err||'Computation failed'};
      }else{
        var rms=parseFloat(r.rmsError)||0;
        var fx=parseFloat(r.fx)||0;
        var fy=parseFloat(r.fy)||0;
        var ratio=fy>0?fx/fy:0;
        var quality='Poor';
        if(rms<0.5&&ratio>=0.95&&ratio<=1.05)quality='Excellent';
        else if(rms<1.5&&ratio>=0.9&&ratio<=1.1)quality='Good';
        else if(rms<3)quality='Fair';
        _calWiz.results[cam.id]={rms:rms,fx:fx,fy:fy,cx:parseFloat(r.cx)||0,cy:parseFloat(r.cy)||0,
          ratio:ratio,quality:quality,frameCount:r.frameCount||0,accepted:false};
        // Update local fixture data
        cam.calibrated=true;cam.rmsError=rms;
        (_fixtures||[]).forEach(function(f){if(f.id===cam.id)f.intrinsicCalibrated=true;});
      }
      _calWizRender();
    });
  });
}

function _calWizAccept(camId){
  if(_calWiz.results[camId])_calWiz.results[camId].accepted=true;
  _calWizRender();
}

function _calWizAcceptAll(){
  var selCams=_calWiz.cameras.filter(function(c){return c.selected&&c.ip;});
  selCams.forEach(function(c){if(_calWiz.results[c.id]&&!_calWiz.results[c.id].error)_calWiz.results[c.id].accepted=true;});
  _calWizRender();
}

function _calWizRecal(camId){
  delete _calWiz.results[camId];
  _calWiz.step=4;
  _calWizRender();
}

// Legacy alias — called from layout panel and tests
function _intrinsicCalStart(fid){
  // Pre-select just this camera and jump to wizard
  _calWiz.step=1;_calWiz.captures=0;_calWiz.captureLog=[];
  _calWiz.results={};_calWiz.markersPlaced=false;_calWiz.stageMap={};
  var cams=(_fixtures||[]).filter(function(f){return f.fixtureType==='camera';});
  _calWiz.cameras=cams.map(function(f){
    return{id:f.id,name:f.name,ip:f.cameraIp||'',camIdx:f.cameraIdx||0,
      selected:f.id===fid,calibrated:false,rmsError:null};
  });
  showTab('settings');_setSection('cameras');
}

function _moverCalStart(fixId){
  var f=null;(_fixtures||[]).forEach(function(fx){if(fx.id===fixId)f=fx;});
  var hasPrimary=f&&f.homePanDmx16!=null&&f.homeTiltDmx16!=null;
  var hasSecondary=f&&!!f.homeSecondary;
  var h='<div style="min-width:420px">';
  h+='<div style="font-size:.85em;color:#94a3b8;margin-bottom:.8em">Calibrate <strong>'+escapeHtml(f?f.name:'fixture')+'</strong>. Pick an action:</div>';
  h+='<div style="display:flex;gap:.6em;flex-direction:column">';
  // Set Home + Movement Direction \u2014 drives the existing two-step Home wizard
  // (primary anchor \u2192 secondary direction calls). This is the only operator
  // task left under the #784 sphere model \u2014 there is no automatic camera-
  // confirmed pass and no manual jog-to-markers wizard.
  var homeBadge='';
  if(hasPrimary&&hasSecondary)homeBadge=' <span style="color:#4ade80;font-size:.78em">\u2713 set</span>';
  else if(hasPrimary)homeBadge=' <span style="color:#fbbf24;font-size:.78em">\u25d0 secondary missing</span>';
  else homeBadge=' <span style="color:#f59e0b;font-size:.78em">\u26a0 required</span>';
  h+='<div class="card" style="padding:.8em;cursor:pointer" onclick="closeModal();_setHomeOpen('+fixId+')">';
  h+='<div style="font-size:.95em;color:#e2e8f0;font-weight:600">\u2699 Set Home and Movement Direction'+homeBadge+'</div>';
  h+='<div style="font-size:.8em;color:#94a3b8;margin-top:.2em">Drive the head to its rotation-forward pose with the 16-bit pan/tilt sliders, then confirm. The wizard then nudges pan + tilt and asks which direction the beam moved.</div>';
  h+='</div>';
  // Verify \u2014 walk surveyed ArUco markers (or operator-defined XYZ list)
  // via /api/mover/<fid>/aim. No camera detection step; operator visually
  // confirms each hit. Read-only \u2014 never mutates the fixture record.
  var verifyDisabled=!hasPrimary||!hasSecondary;
  var verifyStyle='padding:.8em;cursor:'+(verifyDisabled?'default':'pointer')+';opacity:'+(verifyDisabled?'.55':'1');
  var verifyOnclick=verifyDisabled?'':'onclick="_aimVerifyStart('+fixId+')"';
  h+='<div class="card" style="'+verifyStyle+'" '+verifyOnclick+'>';
  h+='<div style="font-size:.95em;color:#e2e8f0;font-weight:600">\u2705 Verify</div>';
  h+='<div style="font-size:.8em;color:#94a3b8;margin-top:.2em">Walk the surveyed ArUco markers one-by-one. The orchestrator aims the head at each marker via <code>/api/mover/'+fixId+'/aim</code>; you confirm Hit / Miss visually.</div>';
  if(verifyDisabled)h+='<div style="font-size:.78em;color:#f59e0b;margin-top:.2em">Set Home + Movement Direction first.</div>';
  h+='</div>';
  h+='</div>';
  h+='<div style="margin-top:.6em"><button class="btn btn-off" onclick="closeModal()">Cancel</button></div>';
  h+='</div>';
  document.getElementById('modal-title').textContent='Calibrate Mover';
  document.getElementById('modal-body').innerHTML=h;
  document.getElementById('modal').style.display='block';
}

// \u2500\u2500 Verify flow (#788) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
// Walks the surveyed ArUco marker registry via POST /api/mover/<fid>/aim
// {x,y,z}. Lamp on per marker via /api/fixtures/<fid>/lamp. No automatic
// detection \u2014 operator clicks Hit / Miss / Skip.

var _aimVerify=null;

function _aimVerifyStart(fid){
  ra('GET','/api/aruco/markers',null,function(r){
    var markers=(r&&r.markers)||[];
    if(!markers.length){
      alert('No surveyed ArUco markers \u2014 register markers in the Setup tab before running Verify.');
      return;
    }
    _aimVerify={fid:fid,markers:markers,idx:0,results:[]};
    _aimVerifyRender();
  });
}

function _aimVerifyRender(){
  if(!_aimVerify){closeModal();return;}
  var fid=_aimVerify.fid;
  var f=null;(_fixtures||[]).forEach(function(fx){if(fx.id===fid)f=fx;});
  var fname=f?f.name:'Fixture '+fid;
  var i=_aimVerify.idx, total=_aimVerify.markers.length;
  if(i>=total){_aimVerifySummary(fname);return;}
  var m=_aimVerify.markers[i];
  var x=Math.round(m.stage&&m.stage[0]||m.x||0);
  var y=Math.round(m.stage&&m.stage[1]||m.y||0);
  var z=Math.round(m.stage&&m.stage[2]||m.z||0);
  var h='<div style="min-width:420px">';
  h+='<div style="font-size:.85em;color:#94a3b8;margin-bottom:.6em">Verify aim for <strong>'+escapeHtml(fname)+'</strong> \u2014 marker '+(i+1)+' of '+total+'.</div>';
  h+='<div class="card" style="padding:.7em;margin-bottom:.6em">';
  h+='<div style="font-size:.85em;color:#e2e8f0">Marker <b>#'+escapeHtml(String(m.id))+'</b></div>';
  h+='<div style="font-size:.78em;color:#94a3b8;margin-top:.2em;font-family:monospace">stage = ('+x+', '+y+', '+z+') mm</div>';
  h+='<div id="aimv-status" style="font-size:.78em;color:#64748b;margin-top:.4em">Ready to aim.</div>';
  h+='</div>';
  if(_aimVerify.results.length){
    h+='<div style="font-size:.78em;color:#94a3b8;margin-bottom:.3em">Progress:</div>';
    h+='<div style="font-size:.75em;font-family:monospace;color:#cbd5e1;margin-bottom:.5em">';
    _aimVerify.results.forEach(function(r){
      var icon=r.hit==='hit'?'\u2705':r.hit==='miss'?'\u274c':'\u23ed';
      h+='<div>'+icon+' '+escapeHtml(String(r.id))+' \u2014 '+r.hit+(r.detail?' ('+escapeHtml(r.detail)+')':'')+'</div>';
    });
    h+='</div>';
  }
  h+='<div style="display:flex;gap:.4em;flex-wrap:wrap;margin-top:.6em">';
  h+='<button class="btn btn-on" onclick="_aimVerifyAim()">Aim &amp; Lamp On</button>';
  h+='<button class="btn" style="background:#15803d;color:#bbf7d0" onclick="_aimVerifyMark(\'hit\')">Hit</button>';
  h+='<button class="btn" style="background:#7f1d1d;color:#fecaca" onclick="_aimVerifyMark(\'miss\')">Miss</button>';
  h+='<button class="btn" style="background:#334155;color:#94a3b8" onclick="_aimVerifyMark(\'skip\')">Skip</button>';
  h+='<button class="btn btn-off" style="margin-left:auto" onclick="_aimVerifyEnd()">End</button>';
  h+='</div></div>';
  document.getElementById('modal-title').textContent='Verify Aim';
  document.getElementById('modal-body').innerHTML=h;
  document.getElementById('modal').style.display='block';
}

function _aimVerifyAim(){
  if(!_aimVerify)return;
  var fid=_aimVerify.fid;
  var m=_aimVerify.markers[_aimVerify.idx];
  if(!m)return;
  var x=Number(m.stage&&m.stage[0]!=null?m.stage[0]:m.x||0);
  var y=Number(m.stage&&m.stage[1]!=null?m.stage[1]:m.y||0);
  var z=Number(m.stage&&m.stage[2]!=null?m.stage[2]:m.z||0);
  var st=document.getElementById('aimv-status');
  if(st)st.innerHTML='<span style="color:#fbbf24">Sending aim\u2026</span>';
  ra('POST','/api/mover/'+fid+'/aim',{x:x,y:y,z:z},function(r){
    if(!r||r.err){
      if(st)st.innerHTML='<span style="color:#f87171">Aim failed: '+escapeHtml(r&&(r.err||r.detail)||'unknown')+'</span>';
      return;
    }
    ra('POST','/api/fixtures/'+fid+'/lamp',{on:true},function(){
      if(st)st.innerHTML='<span style="color:#34d399">Aimed \u2192 pan='+(r.panDmx16||'?')+' tilt='+(r.tiltDmx16||'?')+'. Lamp on. Click Hit or Miss.</span>';
    });
  });
}

function _aimVerifyMark(verdict){
  if(!_aimVerify)return;
  var m=_aimVerify.markers[_aimVerify.idx];
  if(m)_aimVerify.results.push({id:m.id,hit:verdict});
  _aimVerify.idx++;
  _aimVerifyRender();
}

function _aimVerifySummary(fname){
  var hits=_aimVerify.results.filter(function(r){return r.hit==='hit';}).length;
  var miss=_aimVerify.results.filter(function(r){return r.hit==='miss';}).length;
  var skip=_aimVerify.results.filter(function(r){return r.hit==='skip';}).length;
  var total=_aimVerify.results.length;
  var pass=miss===0&&hits>0;
  var h='<div style="min-width:420px">';
  h+='<div style="font-size:.95em;font-weight:600;margin-bottom:.4em;color:'+(pass?'#34d399':'#fbbf24')+'">'+(pass?'\u2705 Verify PASS':'\u26a0 Verify \u2014 operator review needed')+'</div>';
  h+='<div style="font-size:.82em;color:#94a3b8;margin-bottom:.6em">Fixture: <strong>'+escapeHtml(fname)+'</strong> \u2014 '+hits+' hit / '+miss+' miss / '+skip+' skip ('+total+' markers).</div>';
  if(miss>0){
    h+='<div style="font-size:.78em;color:#94a3b8;margin-bottom:.4em">Suggested next step: re-run <em>Set Home and Movement Direction</em>, or revisit fixture <code>rotation</code> in the Edit modal.</div>';
  }
  h+='<div style="font-size:.75em;font-family:monospace;color:#cbd5e1;background:#0a0f1a;border:1px solid #1e293b;border-radius:4px;padding:.4em;max-height:160px;overflow:auto">';
  _aimVerify.results.forEach(function(r){
    var icon=r.hit==='hit'?'\u2705':r.hit==='miss'?'\u274c':'\u23ed';
    h+='<div>'+icon+' '+escapeHtml(String(r.id))+' \u2014 '+r.hit+'</div>';
  });
  h+='</div>';
  h+='<div style="display:flex;gap:.4em;margin-top:.6em">';
  h+='<button class="btn btn-on" onclick="_aimVerifyEnd()">Done</button>';
  h+='</div></div>';
  document.getElementById('modal-title').textContent='Verify Aim \u2014 Results';
  document.getElementById('modal-body').innerHTML=h;
}

function _aimVerifyEnd(){
  var fid=_aimVerify?_aimVerify.fid:null;
  _aimVerify=null;
  if(fid!=null)ra('POST','/api/fixtures/'+fid+'/lamp',{on:false},function(){});
  closeModal();
}
// ── Automatic mover calibration wizard (#502 / #720) — DELETED in #927 ──
// The camera-driven wizard (_moverCalAutoStart → _moverCalGo → _moverCalPoll
// → _moverCalRenderComplete, the SMART coverage/validation panels and the
// residual table) drove /api/calibration/mover/<fid>/*, which #784 PR-7
// removed. It had no entry point left: _moverCalStart above is the live
// Calibrate menu (Set Home + Movement Direction, Verify).

// ── Manual mover calibration (#368) — DELETED in #788 ──────────────
// Replaced by sphere-model aim + Set Home + Movement Direction (#784)
// + _aimVerifyStart marker walk (above). Old _moverCalManualStart /
// _manCal* render+jog+save chain (~515 lines) lived here; the chain
// has no remaining callers and the SMART pipeline it wrapped no
// longer exists. Do not re-add jog-to-markers without consulting
// CLAUDE.md and #784/#785.

// ── Tracking mode — live person markers ──────────────────────────────
var _trackingCams={};  // {camId: true}
var _trackPollTimer=null;

function _trackToggle(camId){
  if(_trackingCams[camId]){
    _trackStop(camId);
  }else{
    _trackStart(camId);
  }
}

function _setupTrackToggle(camId){
  var btn=document.getElementById('setup-trk-'+camId);
  if(btn){btn.disabled=true;btn.textContent='...';}
  _trackToggle(camId);
}

function _trackBtnSync(camId){
  var active=!!_trackingCams[camId];
  // Update Setup tab button if present
  var sb=document.getElementById('setup-trk-'+camId);
  if(sb){sb.disabled=false;sb.textContent=active?'Stop Track':'Track';sb.style.background=active?'#9f1239':'#be185d';}
  // Update modal button if present
  var mb=document.getElementById('trk-btn-'+camId);
  if(mb){mb.textContent=active?'Stop Track':'Track';mb.style.background=active?'#9f1239':'#be185d';}
}

function _trackStart(camId){
  var f=null;(_fixtures||[]).forEach(function(fx){if(fx.id===camId)f=fx;});
  var classes=(f&&f.trackClasses)?f.trackClasses:["person"];
  var fps=(f&&f.trackFps)?f.trackFps:2;
  var thr=(f&&f.trackThreshold)?f.trackThreshold:0.4;
  var ttl=(f&&f.trackTtl)?f.trackTtl:5;
  var reid=(f&&f.trackReidMm)?f.trackReidMm:500;
  document.getElementById('hs').textContent='Starting tracking...';
  ra('POST','/api/cameras/'+camId+'/track/start',{fps:fps,threshold:thr,ttl:ttl,classes:classes,reidMm:reid},function(r){
    if(r&&r.ok){
      _trackingCams[camId]=true;
      var lbl=classes.length===1?classes[0]:classes.length+' classes';
      document.getElementById('hs').textContent='Tracking active \u2014 watching for '+lbl;
      _trackPollStart();
    }else{
      document.getElementById('hs').textContent='Track start failed: '+(r&&r.err||'unknown');
    }
    _trackBtnSync(camId);
  });
}

function _trackStop(camId){
  ra('POST','/api/cameras/'+camId+'/track/stop',{},function(r){
    delete _trackingCams[camId];
    document.getElementById('hs').textContent='Tracking stopped';
    if(!Object.keys(_trackingCams).length)_trackPollStop();
    _trackBtnSync(camId);
  });
}

function _trackPollStart(){
  if(_trackPollTimer)return;
  _trackPollTimer=setInterval(function(){
    loadObjects(function(){
      if(_s3d.inited)_s3dRenderObjects();
    });
  },1500);
}

function _trackPollStop(){
  if(_trackPollTimer){clearInterval(_trackPollTimer);_trackPollTimer=null;}
}

// ── Environment point cloud scan + 3D preview ────────────────────────
var _pointCloudData=null;
var _pointCloudVisible=false;

function _envScan(){
  document.getElementById('modal-title').textContent='Environment Scan';
  document.getElementById('modal-body').innerHTML=
    '<p style="color:#94a3b8;font-size:.85em;margin-bottom:.6em">Scanning the environment with all positioned cameras. This builds a 3D point cloud of the physical space.</p>'
    +'<div class="prog-bar" style="height:10px;margin-bottom:.5em"><div class="prog-fill" id="env-scan-fill" style="width:0%"></div></div>'
    +'<div id="env-scan-msg" style="font-size:.82em;color:#64748b">Starting...</div>';
  document.getElementById('modal').style.display='block';
  ra('POST','/api/space/scan',{},function(r){
    if(!r||!r.ok){
      document.getElementById('env-scan-msg').innerHTML='<span style="color:#f66">'+(r&&r.err||'Failed')+'</span>';
      return;
    }
    var poll=setInterval(function(){
      ra('GET','/api/space/scan/status',null,function(s){
        var fill=document.getElementById('env-scan-fill');
        var msg=document.getElementById('env-scan-msg');
        if(!fill||!msg){clearInterval(poll);return;}
        fill.style.width=s.progress+'%';
        msg.textContent=s.message||('Progress: '+s.progress+'%');
        if(!s.running){
          clearInterval(poll);
          if(s.totalPoints>0){
            fill.style.background='#059669';
            msg.innerHTML='<span style="color:#4ade80">\u2713 '+s.totalPoints+' points captured</span>'
              +' <button class="btn btn-on" onclick="closeModal();_loadPointCloud()" style="margin-left:.5em;font-size:.8em">Show in 3D</button>';
          }else{
            msg.innerHTML='<span style="color:#fbbf24">No points captured</span>';
          }
        }
      });
    },1000);
  });
}

function _loadPointCloud(cb){
  // #701 — fetch cloud data only. The caller decides whether to make it
  // visible / render / persist, based on the operator's intent at the
  // moment the load completes (which may differ from when it started).
  ra('GET','/api/space',null,function(r){
    var ok=!!(r&&r.ok&&r.points);
    if(ok){
      _pointCloudData=r;
      var hs=document.getElementById('hs');
      if(hs)hs.textContent=r.totalPoints+' point cloud loaded';
    }
    // #766 — sync the View-menu Point Cloud row's enabled/disabled state
    // with whether scan data is now available.
    _refreshPointCloudGate();
    if(cb)cb(ok);
  });
}

// #766 — gate the Point Cloud checkbox on scan-data availability so the
// operator can't toggle into a state the SPA must immediately revert. The
// previous "allow click → async load → silent revert" flow desynced both
// the checkbox state and the persisted pref. Now the row is plainly
// disabled with a hover tooltip when no scan exists; click-while-loading
// is also blocked so the second-click race in #766 is impossible.
function _refreshPointCloudGate(){
  var cb=document.getElementById('vw-cloud');
  if(!cb)return;
  var have=!!_pointCloudData;
  cb.disabled=!have;
  // Place the tooltip on the row (parent label) so the hint is visible
  // when the operator hovers the disabled checkbox or its label.
  var row=cb.closest?(cb.closest('label')||cb.parentElement):cb.parentElement;
  if(row){
    row.title=have?'':'Run environment scan first to enable Point Cloud view';
    if(have){row.classList&&row.classList.remove('vw-row-disabled');}
    else{row.classList&&row.classList.add('vw-row-disabled');}
  }
}

function _togglePointCloud(){
  // #766 — checkbox is gated on scan-data availability. If we somehow get
  // here with no data (e.g. legacy button-driven path), disable+early-return
  // instead of kicking off an async load that races a second click.
  var cb=document.getElementById('vw-cloud');
  if(!_pointCloudData){
    if(cb)cb.checked=false;
    _pointCloudVisible=false;
    _updateCloudBtn();
    _refreshPointCloudGate();
    // Do NOT call _persistCloudPref(false) — the operator never asked for
    // OFF; transient unavailability shouldn't overwrite their saved pref.
    var hs=document.getElementById('hs');
    if(hs)hs.textContent='No point cloud — run environment scan first';
    return;
  }
  var desired=cb?cb.checked:!_pointCloudVisible;
  _pointCloudVisible=desired;
  if(_s3d.inited)_renderPointCloud();
  _updateCloudBtn();
  _persistCloudPref(desired);
}

// #638 — persist point-cloud visibility directly (Bug 2: previously only
// written when another toggle triggered _viewSave; could be lost on reload).
function _persistCloudPref(visible){
  try{
    var raw=localStorage.getItem('slyled-view-prefs');
    var p=raw?JSON.parse(raw):{};
    p.cloud=!!visible;
    localStorage.setItem('slyled-view-prefs',JSON.stringify(p));
  }catch(e){}
}

function _updateCloudBtn(){
  var btn=document.getElementById('btn-show-cloud');
  if(btn){
    btn.style.background=_pointCloudVisible?'#1e3a5f':'';
    btn.style.color=_pointCloudVisible?'#93c5fd':'';
  }
  var cb=document.getElementById('vw-cloud');
  if(cb)cb.checked=_pointCloudVisible;
}

function _renderPointCloud(){
  if(!_s3d.inited)return;
  // Remove old cloud
  _s3d.scene.children.forEach(function(c){if(c.userData&&c.userData.pointCloud)c.visible=false;});
  var old=_s3d.scene.children.filter(function(c){return c.userData&&c.userData.pointCloud;});
  old.forEach(function(c){_s3d.scene.remove(c);if(c.geometry)c.geometry.dispose();if(c.material)c.material.dispose();});

  if(!_pointCloudVisible||!_pointCloudData||!_pointCloudData.points)return;

  var pts=_pointCloudData.points;
  var positions=new Float32Array(pts.length*3);
  var colors=new Float32Array(pts.length*3);
  for(var i=0;i<pts.length;i++){
    // Stage→Three.js: X=X, Y(depth)→Z, Z(height)→Y  (matches _s3dPos)
    positions[i*3]=pts[i][0]/1000;      // stage X → 3D X
    positions[i*3+1]=pts[i][2]/1000;    // stage Z (height) → 3D Y (up)
    positions[i*3+2]=pts[i][1]/1000;    // stage Y (depth)  → 3D Z (depth)
    colors[i*3]=pts[i][3]/255;
    colors[i*3+1]=pts[i][4]/255;
    colors[i*3+2]=pts[i][5]/255;
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  var mat=new THREE.PointsMaterial({size:0.06,vertexColors:true,transparent:true,opacity:0.7,sizeAttenuation:true,depthWrite:false});
  var cloud=new THREE.Points(geo,mat);
  cloud.userData.pointCloud=true;
  _s3d.scene.add(cloud);
}
