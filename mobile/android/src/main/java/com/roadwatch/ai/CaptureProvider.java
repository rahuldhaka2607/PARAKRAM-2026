package com.roadwatch.ai;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

public class CaptureProvider extends ContentProvider {
  static final Uri PHOTO = Uri.parse("content://com.roadwatch.ai.capture/photo");
  static File photo(android.content.Context ctx) { return new File(ctx.getCacheDir(), "roadwatch-capture.jpg"); }
  private File resolve(Uri u) {
    if (!PHOTO.equals(u)) throw new IllegalArgumentException("Unknown photo URI");
    return photo(getContext());
  }
  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { resolve(u); return "image/jpeg"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    return ParcelFileDescriptor.open(resolve(u), ParcelFileDescriptor.parseMode(mode));
  }
  @Override public Cursor query(Uri u,String[] projection,String sel,String[] args,String sort) {
    File f=resolve(u);
    String[] cols=projection!=null?projection:new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
    Object[] row=new Object[cols.length];
    for(int i=0;i<cols.length;i++){
      if(OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i]="roadwatch-capture.jpg";
      else if(OpenableColumns.SIZE.equals(cols[i])) row[i]=f.length();
    }
    MatrixCursor c=new MatrixCursor(cols); c.addRow(row); return c;
  }
  @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
  @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
  @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
}
