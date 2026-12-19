using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices; using System.IO;
public static class ShortsTool {
  public static byte[] Load(string p, out int w, out int h) {
    using (var src = new Bitmap(p)) {
      w = src.Width; h = src.Height;
      var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
      using (var g = Graphics.FromImage(bmp)) { g.Clear(Color.Transparent); g.DrawImage(src, 0, 0, w, h); }
      var d = bmp.LockBits(new Rectangle(0,0,w,h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      var raw = new byte[w*h*4];
      for (int y=0;y<h;y++) Marshal.Copy(d.Scan0 + y*d.Stride, raw, y*w*4, w*4);
      bmp.UnlockBits(d); bmp.Dispose(); return raw; // BGRA
    }
  }
  public static void Save(byte[] raw, int w, int h, string p) {
    var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var d = bmp.LockBits(new Rectangle(0,0,w,h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    for (int y=0;y<h;y++) Marshal.Copy(raw, y*w*4, d.Scan0 + y*d.Stride, w*4);
    bmp.UnlockBits(d); bmp.Save(p, ImageFormat.Png); bmp.Dispose();
  }
  static double Lum(byte[] r, int i) { return 0.299*r[i+2] + 0.587*r[i+1] + 0.114*r[i]; }

  // Learn from existing (base, layer) pairs: colour stats of shorts pixels and luminance->grey LUT.
  public static double[] mean = new double[3], sd = new double[3];
  public static double[] lut = new double[256];
  public static string Learn(string[] bases, string[] layers) {
    var sum = new double[256]; var cnt = new double[256]; var s = new double[3]; var s2 = new double[3]; double n = 0;
    var gamma = new List<double>();
    for (int k=0;k<bases.Length;k++) {
      int w,h,w2,h2; var b = Load(bases[k], out w, out h); var l = Load(layers[k], out w2, out h2);
      for (int i=0;i<w*h;i++) { int o=i*4; if (l[o+3] < 200 || b[o+3] < 200) continue;
        int L = (int)Math.Round(Lum(b,o)); sum[L] += l[o+1]; cnt[L]++;
        double R=b[o+2], G=b[o+1], B=b[o]; double m=(R+G+B)/3+1;
        var f = new double[]{ R/m, G/m, (R+G+B)/3 };
        for (int c=0;c<3;c++){ s[c]+=f[c]; s2[c]+=f[c]*f[c]; } n++; }
    }
    for (int c=0;c<3;c++){ mean[c]=s[c]/n; sd[c]=Math.Sqrt(Math.Max(1e-9, s2[c]/n-mean[c]*mean[c])); }
    // LUT: fill gaps by interpolation, then smooth
    double last=-1; int lastI=-1;
    for (int L=0;L<256;L++) if (cnt[L] > 20) { double v=sum[L]/cnt[L]; if (lastI<0) for (int j=0;j<L;j++) lut[j]=v; else for (int j=lastI+1;j<L;j++) lut[j]=last+(v-last)*(j-lastI)/(double)(L-lastI); lut[L]=v; last=v; lastI=L; }
    for (int j=lastI+1;j<256;j++) lut[j]=last;
    var sm = new double[256]; for (int L=0;L<256;L++){ double a=0,c2=0; for(int d=-3;d<=3;d++){int q=L+d; if(q<0||q>255)continue; a+=lut[q]; c2++;} sm[L]=a/c2; } lut=sm;
    var sb = new System.Text.StringBuilder();
    sb.AppendFormat("n={0} mean r/m={1:F3} g/m={2:F3} lum={3:F1} sd={4:F3} {5:F3} {6:F1}\n", n, mean[0],mean[1],mean[2], sd[0],sd[1],sd[2]);
    for (int L=0;L<256;L+=16) sb.AppendFormat("L{0}->{1:F0} ", L, lut[L]);
    return sb.ToString();
  }

  // Score: how shorts-like a base pixel is (z-distance in chroma + lum).
  public static double ZPub(byte[] b,int o){return Z(b,o);}
  static double Z(byte[] b, int o) {
    double R=b[o+2], G=b[o+1], B=b[o]; double m=(R+G+B)/3+1;
    double z0=(R/m-mean[0])/sd[0], z1=(G/m-mean[1])/sd[1], z2=((R+G+B)/3-mean[2])/sd[2];
    return Math.Sqrt(z0*z0+z1*z1+0.5*z2*z2);
  }

  // polygon: flat x,y list (region the shorts can be in). zmax: colour tolerance.
  public static string Make(string basePath, int[] poly, double zmax, double zhard, int close, double gmax, double rmax, string outLayer, string overlay) {
    int w,h; var b = Load(basePath, out w, out h);
    var inPoly = new bool[w*h];
    using (var gp = new System.Drawing.Drawing2D.GraphicsPath()) {
      var pts = new PointF[poly.Length/2]; for (int i=0;i<pts.Length;i++) pts[i]=new PointF(poly[2*i], poly[2*i+1]);
      gp.AddPolygon(pts);
      for (int y=0;y<h;y++) for (int x=0;x<w;x++) inPoly[y*w+x] = gp.IsVisible(x, y);
    }
    var m = new bool[w*h];
    for (int i=0;i<w*h;i++){ int o=i*4; if (!inPoly[i] || b[o+3] < 128) continue; if (Z(b,o) <= zmax || Lum(b,o) < 30) m[i]=true; }
    // morphological close (dilate then erode) to fill texture holes, limited to polygon and opaque
    if (close > 0) { m = Dil(m,w,h,close); m = Ero(m,w,h,close); }
    // fill enclosed holes
    m = FillHoles(m,w,h);
    // drop small components
    m = KeepBig(m,w,h,400);
    var ex=new bool[w*h]; for(int i=0;i<w*h;i++){int o=i*4; double R=b[o+2],G=b[o+1],B=b[o]; double mm=(R+G+B)/3+1; ex[i]= Lum(b,o)>zhard || G/mm>gmax || R/mm>rmax || (R/mm>1.30 && Lum(b,o)>95); }
    ex = Dil(ex,w,h,1);
    for (int i=0;i<w*h;i++) if (!inPoly[i] || b[i*4+3] < 128 || ex[i]) m[i]=false;
    m = KeepBig(m,w,h,400);
    { var inv=new bool[w*h]; for(int i=0;i<w*h;i++) inv[i]=!m[i]; var small=KeepBig(inv,w,h,250); for(int i=0;i<w*h;i++) if(!m[i] && !small[i] && b[i*4+3]>=128) m[i]=true; }
    var outp = new byte[w*h*4]; int cnt=0;
    for (int i=0;i<w*h;i++){ if(!m[i]) continue; int o=i*4; byte g=(byte)Math.Max(0,Math.Min(255,Math.Round(lut[(int)Math.Round(Lum(b,o))])));
      outp[o]=g; outp[o+1]=g; outp[o+2]=g; outp[o+3]=b[o+3]; cnt++; }
    Save(outp,w,h,outLayer);
    if (!string.IsNullOrEmpty(overlay)) {
      var ov = (byte[])b.Clone();
      for (int i=0;i<w*h;i++){ int o=i*4; if (m[i]) { ov[o+2]=(byte)((ov[o+2]+255)/2); ov[o+1]=(byte)(ov[o+1]/2); ov[o]=(byte)(ov[o]/2); }
        else if (inPoly[i] && ((i%w + i/w)%6==0)) { ov[o]=255; ov[o+1]=255; ov[o+2]=0; ov[o+3]=255; } }
      Save(ov,w,h,overlay);
    }
    return "mask px=" + cnt;
  }
  static bool[] Dil(bool[] m,int w,int h,int r){ var o=new bool[w*h]; for(int y=0;y<h;y++)for(int x=0;x<w;x++){ if(!m[y*w+x])continue; for(int dy=-r;dy<=r;dy++){int yy=y+dy; if(yy<0||yy>=h)continue; for(int dx=-r;dx<=r;dx++){int xx=x+dx; if(xx<0||xx>=w||dx*dx+dy*dy>r*r)continue; o[yy*w+xx]=true;}}} return o; }
  static bool[] Ero(bool[] m,int w,int h,int r){ var inv=new bool[w*h]; for(int i=0;i<w*h;i++)inv[i]=!m[i]; var d=Dil(inv,w,h,r); var o=new bool[w*h]; for(int i=0;i<w*h;i++)o[i]=!d[i]; return o; }
  static bool[] FillHoles(bool[] m,int w,int h){ var outside=new bool[w*h]; var q=new Queue<int>();
    for(int x=0;x<w;x++){ foreach(int y in new[]{0,h-1}){int i=y*w+x; if(!m[i]&&!outside[i]){outside[i]=true;q.Enqueue(i);}} }
    for(int y=0;y<h;y++){ foreach(int x in new[]{0,w-1}){int i=y*w+x; if(!m[i]&&!outside[i]){outside[i]=true;q.Enqueue(i);}} }
    while(q.Count>0){int i=q.Dequeue(); int x=i%w,y=i/w; int[] nb={i-1,i+1,i-w,i+w}; bool[] ok={x>0,x<w-1,y>0,y<h-1}; for(int k=0;k<4;k++){ if(!ok[k])continue; int j=nb[k]; if(!m[j]&&!outside[j]){outside[j]=true;q.Enqueue(j);} } }
    var o=new bool[w*h]; for(int i=0;i<w*h;i++)o[i]=m[i]||!outside[i]; return o; }
  static bool[] KeepBig(bool[] m,int w,int h,int min){ var lab=new int[w*h]; var o=new bool[w*h]; int id=0;
    for(int s=0;s<w*h;s++){ if(!m[s]||lab[s]!=0)continue; id++; var comp=new List<int>(); var q=new Queue<int>(); q.Enqueue(s); lab[s]=id;
      while(q.Count>0){int i=q.Dequeue(); comp.Add(i); int x=i%w,y=i/w; int[] nb={i-1,i+1,i-w,i+w}; bool[] ok={x>0,x<w-1,y>0,y<h-1}; for(int k=0;k<4;k++){ if(!ok[k])continue; int j=nb[k]; if(m[j]&&lab[j]==0){lab[j]=id;q.Enqueue(j);} } }
      if(comp.Count>=min) foreach(int i in comp) o[i]=true; }
    return o; }

  // Composite: base, then layer tinted by colour (per channel multiply by color/148), alpha-over. Crop region, scale.
  public static void Preview(string basePath, string layerPath, int cr, int cg, int cb, int x0,int y0,int cw,int ch, string outp) {
    int w,h,w2,h2; var b = Load(basePath,out w,out h); var o=(byte[])b.Clone();
    if (!string.IsNullOrEmpty(layerPath)) { var l = Load(layerPath,out w2,out h2);
      for(int i=0;i<w*h;i++){ int p=i*4; double a=l[p+3]/255.0; if(a<=0)continue;
        double R=Math.Min(255,l[p+2]*cr/148.0), G=Math.Min(255,l[p+1]*cg/148.0), B=Math.Min(255,l[p]*cb/148.0);
        o[p+2]=(byte)(R*a+o[p+2]*(1-a)); o[p+1]=(byte)(G*a+o[p+1]*(1-a)); o[p]=(byte)(B*a+o[p]*(1-a)); o[p+3]=(byte)Math.Max(o[p+3],l[p+3]); } }
    var c = new byte[cw*ch*4];
    for(int y=0;y<ch;y++)for(int x=0;x<cw;x++){ int s=((y+y0)*w+(x+x0))*4, d=(y*cw+x)*4; double a=o[s+3]/255.0;
      c[d]=(byte)(o[s]*a+235*(1-a)); c[d+1]=(byte)(o[s+1]*a+235*(1-a)); c[d+2]=(byte)(o[s+2]*a+235*(1-a)); c[d+3]=255; }
    Save(c,cw,ch,outp);
  }
}
