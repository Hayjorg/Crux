"""Video of a climber -> joints per frame, with the camera's own movement taken out.
python3 track.py clip.mp4 out.json [--model pose_landmarker_heavy.task] [--check check.mp4]
Everything runs on this machine; the clip is never uploaded."""
import argparse, json, os, sys
import cv2, numpy as np
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
from scipy.signal import savgol_filter, medfilt
J = {11:'l_shoulder',12:'r_shoulder',13:'l_elbow',14:'r_elbow',15:'l_wrist',16:'r_wrist',19:'l_hand',20:'r_hand',
     23:'l_hip',24:'r_hip',25:'l_knee',26:'r_knee',27:'l_ankle',28:'r_ankle',31:'l_toe',32:'r_toe',0:'nose'}
BONES = [(11,12),(23,24),(11,23),(12,24),(11,13),(13,15),(12,14),(14,16),(23,25),(25,27),(24,26),(26,28),(27,31),(28,32)]

def detector(model, video):
    o = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=model, delegate=BaseOptions.Delegate.CPU),
        running_mode=vision.RunningMode.VIDEO if video else vision.RunningMode.IMAGE, num_poses=1,
        min_pose_detection_confidence=.3, min_pose_presence_confidence=.3, min_tracking_confidence=.3)
    return vision.PoseLandmarker.create_from_options(o)

def run(det, img, ts=None):
    im = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB).copy())
    r = det.detect_for_video(im, ts) if ts is not None else det.detect(im)
    if not r.pose_landmarks: return None
    return np.array([[p.x*img.shape[1], p.y*img.shape[0], p.visibility] for p in r.pose_landmarks[0]])

def fill(a, ok):
    i = np.arange(len(a))
    return np.interp(i, i[ok], a[ok]) if ok.sum() > 1 else a

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('clip'); ap.add_argument('out')
    ap.add_argument('--model', default='pose_landmarker_heavy.task'); ap.add_argument('--check'); ap.add_argument('--start', type=float, default=0); ap.add_argument('--end', type=float, default=1e9)
    A = ap.parse_args()
    cap = cv2.VideoCapture(A.clip); fps = cap.get(cv2.CAP_PROP_FPS) or 30
    F = []; k = -1
    while True:
        ok, f = cap.read(); k += 1
        if not ok or k/fps > A.end: break
        if k/fps < A.start: continue
        s = 1080/max(f.shape[:2]); F.append(cv2.resize(f, None, fx=s, fy=s) if s < 1 else f)
    if not F: sys.exit('No frames could be read from that clip.')
    n = len(F); h, w = F[0].shape[:2]
    # pass 1: whole frame, to find him. pass 2: a crop that follows him, so a small climber is seen large.
    det = detector(A.model, False); boxes = [None]*n
    for i in range(0, n, 5):
        L = run(det, F[i])
        if L is not None: boxes[i] = [L[11:29,0].min(), L[11:29,1].min(), L[11:29,0].max(), L[11:29,1].max()]
    good = np.array([b is not None for b in boxes])
    if good.sum() < 2: sys.exit('No climber found. A brighter or closer clip, with the whole body in frame, should help.')
    B = np.stack([fill(np.array([b[c] if b else 0. for b in boxes]), good) for c in range(4)], 1)
    cx, cy = (B[:,0]+B[:,2])/2, (B[:,1]+B[:,3])/2; side = np.median(np.maximum(B[:,2]-B[:,0], B[:,3]-B[:,1]))*1.75
    det = detector(A.model, True); P = np.full((n,33,3), np.nan); S = 640
    for i in range(n):
        x0, y0 = cx[i]-side/2, cy[i]-side/2; M = np.float32([[S/side,0,-x0*S/side],[0,S/side,-y0*S/side]])
        L = run(det, cv2.warpAffine(F[i], M, (S,S), borderValue=(127,127,127)), int(i*1000/fps))
        if L is not None: P[i,:,0] = L[:,0]*side/S+x0; P[i,:,1] = L[:,1]*side/S+y0; P[i,:,2] = L[:,2]
    seen = ~np.isnan(P[:,11,0])
    # camera movement: follow the wall (everything outside his box) from frame to frame
    C = [np.eye(3)]; g0 = cv2.cvtColor(F[0], cv2.COLOR_BGR2GRAY)
    for i in range(1, n):
        g1 = cv2.cvtColor(F[i], cv2.COLOR_BGR2GRAY); m = np.full(g0.shape, 255, np.uint8)
        b = B[i-1]; p = .12*side; cv2.rectangle(m, (int(b[0]-p),int(b[1]-1.6*p)), (int(b[2]+p),int(b[3]+p)), 0, -1)
        q = cv2.goodFeaturesToTrack(g0, 300, .01, 8, mask=m); T = None
        if q is not None and len(q) > 10:
            r, st, _ = cv2.calcOpticalFlowPyrLK(g0, g1, q, None); st = st.ravel() == 1
            if st.sum() > 10: T, _ = cv2.estimateAffinePartial2D(r[st], q[st], method=cv2.RANSAC, ransacReprojThreshold=1.5)
        C.append(C[-1] @ (np.vstack([T,[0,0,1]]) if T is not None else np.eye(3))); g0 = g1
    C = np.array(C); X = np.zeros((n,33,2)); conf = np.nan_to_num(P[:,:,2])
    win = max(5, int(fps*.23)//2*2+1); ker = max(3, int(fps*.1)//2*2+1)
    for j in range(33):
        ok = seen & (conf[:,j] > .5) if (seen & (conf[:,j] > .5)).sum() > n*.2 else seen
        xy = np.stack([fill(np.nan_to_num(P[:,j,c]), ok) for c in (0,1)], 1)
        xy = np.einsum('nij,nj->ni', C, np.c_[xy, np.ones(n)])[:,:2]
        for c in (0,1): X[:,j,c] = savgol_filter(medfilt(np.pad(xy[:,c], ker, 'edge'), ker)[ker:-ker], win, 2)
    json.dump(dict(clip_fps=fps, start=max(A.start,0), frames=n, seen=float(seen.mean()),
        joints={J[j]: X[:,j].round(2).tolist() for j in J}, conf={J[j]: conf[:,j].round(2).tolist() for j in J}, camera=C.round(5).tolist()), open(A.out,'w'))
    print(f'{n} frames, climber found in {seen.mean():.0%}, camera drift {np.abs(C[:,:2,2]).max():.0f} px')
    if A.check:
        vw = cv2.VideoWriter(A.check, cv2.VideoWriter_fourcc(*'mp4v'), fps, (w,h))
        for i in range(n):
            I = np.linalg.inv(C[i]); q = (I @ np.c_[X[i], np.ones(33)].T).T[:,:2].astype(int); f = F[i].copy()
            for a,b in BONES: cv2.line(f, tuple(map(int,q[a])), tuple(map(int,q[b])), (0,220,255) if a%2 else (255,160,0), 3, cv2.LINE_AA)
            vw.write(f)
        vw.release()
