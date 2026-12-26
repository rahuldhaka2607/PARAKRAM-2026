package com.roadwatch.ai;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
  private static final String HOME="https://roadwatch-ai-8kif.onrender.com/";
  private static final int PICK=40, LOCATION=41;
  private WebView web;
  private ProgressBar progress;
  private LinearLayout error;
  private ValueCallback<Uri[]> fileCallback;
  private GeolocationPermissions.Callback geoCallback;
  private String geoOrigin;
  private String failedUrl=HOME;

  private boolean trusted(Uri uri) {
    return uri!=null && "https".equalsIgnoreCase(uri.getScheme())
      && "roadwatch-ai-8kif.onrender.com".equalsIgnoreCase(uri.getHost())
      && (uri.getPort()==-1 || uri.getPort()==443) && uri.getUserInfo()==null;
  }

  @Override public void onCreate(Bundle b) {
    super.onCreate(b);
    FrameLayout root=new FrameLayout(this);
    web=new WebView(this);
    root.addView(web,new FrameLayout.LayoutParams(-1,-1));
    progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
    progress.setMax(100);
    root.addView(progress,new FrameLayout.LayoutParams(-1,dp(3),Gravity.TOP));
    error=new LinearLayout(this); error.setOrientation(LinearLayout.VERTICAL);
    error.setGravity(Gravity.CENTER); error.setPadding(dp(28),dp(20),dp(28),dp(20));
    error.setBackgroundColor(Color.rgb(15,23,42)); error.setVisibility(View.GONE);
    TextView heading=new TextView(this); heading.setText("RoadWatch AI"); heading.setTextColor(Color.WHITE); heading.setTextSize(25);
    TextView detail=new TextView(this); detail.setText("Unable to connect. Check your internet connection. The free server can take a minute to wake up."); detail.setTextColor(Color.WHITE); detail.setGravity(Gravity.CENTER); detail.setPadding(0,dp(16),0,dp(18));
    Button retry=new Button(this); retry.setText("Try again"); retry.setOnClickListener(v->{error.setVisibility(View.GONE);web.loadUrl(failedUrl);});
    error.addView(heading); error.addView(detail); error.addView(retry);
    root.addView(error,new FrameLayout.LayoutParams(-1,-1));
    setContentView(root);
    WebSettings s=web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setGeolocationEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(true); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    s.setJavaScriptCanOpenWindowsAutomatically(false); s.setSupportMultipleWindows(false);
    s.setSafeBrowsingEnabled(true);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);

    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
        Uri u=r.getUrl();
        if(trusted(u))return false;
        if(r.isForMainFrame()&&("https".equalsIgnoreCase(u.getScheme())||"http".equalsIgnoreCase(u.getScheme()))){
          try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}
        }
        return true;
      }
      @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap favicon){error.setVisibility(View.GONE);progress.setVisibility(View.VISIBLE);}
      @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError err){
        if(req.isForMainFrame())showError(req.getUrl().toString());
      }
      @Override public void onReceivedHttpError(WebView v,WebResourceRequest req,WebResourceResponse resp){
        if(req.isForMainFrame()&&resp.getStatusCode()>=500)showError(req.getUrl().toString());
      }
      @Override public void onReceivedSslError(WebView v,SslErrorHandler h,android.net.http.SslError err){h.cancel(); showError(HOME);}
    });
    web.setWebChromeClient(new WebChromeClient(){
      @Override public void onProgressChanged(WebView v,int n){progress.setProgress(n);progress.setVisibility(n==100?View.GONE:View.VISIBLE);}
      @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb){
        if(!trusted(Uri.parse(origin))){cb.invoke(origin,false,false);return;}
        if(hasLocation()){cb.invoke(origin,true,false);return;}
        if(geoCallback!=null){geoCallback.invoke(geoOrigin,false,false);}
        geoCallback=cb;geoOrigin=origin;
        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION);
      }
      @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){
        if(!trusted(Uri.parse(web.getUrl()))){cb.onReceiveValue(null);return true;}
        if(fileCallback!=null)fileCallback.onReceiveValue(null);
        fileCallback=cb;
        Intent pick;
        try{pick=params.createIntent();}catch(Exception ex){pick=new Intent(Intent.ACTION_GET_CONTENT);pick.setType("image/*");pick.addCategory(Intent.CATEGORY_OPENABLE);}
        Intent chooser=Intent.createChooser(pick,"Select evidence");
        boolean image=false;
        for(String t:params.getAcceptTypes()){if(t!=null && t.startsWith("image/"))image=true;}
        if(image){
          CaptureProvider.photo(MainActivity.this).delete();
          Intent camera=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
          camera.putExtra(MediaStore.EXTRA_OUTPUT,CaptureProvider.PHOTO);
          camera.setClipData(ClipData.newRawUri("photo",CaptureProvider.PHOTO));
          camera.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
          chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS,new Intent[]{camera});
        }
        try{startActivityForResult(chooser,PICK);}catch(Exception ex){fileCallback.onReceiveValue(null);fileCallback=null;Toast.makeText(MainActivity.this,"No compatible file picker found",Toast.LENGTH_SHORT).show();}
        return true;
      }
    });
    web.setDownloadListener((url,agent,disposition,mime,length)->{
      Uri u=Uri.parse(url); if(!trusted(u)){Toast.makeText(this,"Unsupported download. Open this page in your browser.",Toast.LENGTH_LONG).show();return;}
      try{
        DownloadManager.Request request=new DownloadManager.Request(u);
        String name=URLUtil.guessFileName(url,disposition,mime).replaceAll("[/\\\\]","_");
        request.setTitle(name); if(mime!=null)request.setMimeType(mime);
        String cookies=CookieManager.getInstance().getCookie(url); if(cookies!=null)request.addRequestHeader("Cookie",cookies);
        if(agent!=null)request.addRequestHeader("User-Agent",agent);
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,name);
        ((DownloadManager)getSystemService(DOWNLOAD_SERVICE)).enqueue(request);
        Toast.makeText(this,"Downloading "+name,Toast.LENGTH_SHORT).show();
      }catch(Exception ex){Toast.makeText(this,"Download unavailable",Toast.LENGTH_SHORT).show();}
    });
    if(b==null||web.restoreState(b)==null)web.loadUrl(HOME);
  }
  private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
  private void showError(String url){failedUrl=trusted(Uri.parse(url))?url:HOME;error.setVisibility(View.VISIBLE);progress.setVisibility(View.GONE);}
  private boolean hasLocation(){return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
  @Override public void onRequestPermissionsResult(int code,String[] p,int[] result){super.onRequestPermissionsResult(code,p,result);if(code==LOCATION&&geoCallback!=null){geoCallback.invoke(geoOrigin,hasLocation(),false);geoCallback=null;geoOrigin=null;}}
  @Override protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(code==PICK&&fileCallback!=null){
      Uri[] files=null;
      if(result==RESULT_OK){
        files=WebChromeClient.FileChooserParams.parseResult(result,data);
        if(files==null&&CaptureProvider.photo(this).length()>0)files=new Uri[]{CaptureProvider.PHOTO};
      }
      fileCallback.onReceiveValue(files);fileCallback=null;
    }
  }
  @Override protected void onPause(){super.onPause();CookieManager.getInstance().flush();}
  @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);web.saveState(b);}
  @Override public void onBackPressed(){if(error.getVisibility()==View.VISIBLE){error.setVisibility(View.GONE);}else if(web.canGoBack())web.goBack();else super.onBackPressed();}
  @Override protected void onDestroy(){if(fileCallback!=null)fileCallback.onReceiveValue(null);if(geoCallback!=null)geoCallback.invoke(geoOrigin,false,false);web.destroy();super.onDestroy();}
}
