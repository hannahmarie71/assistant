package org.ollamaassistant.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {

    private static final String PREFS   = "assistant";
    private static final String KEY_URL = "server_url";
    private static final String DEFAULT_URL = "http://127.0.0.1:8770";

    private static final String ACTION_SETTINGS = "org.ollamaassistant.app.SETTINGS";

    private boolean night() {
        return (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private int accent()  { return Color.parseColor(night() ? "#f08a4b" : "#e8793a"); }
    private int bg()      { return Color.parseColor(night() ? "#0c0c0c" : "#fbfbf9"); }
    private int ink()     { return Color.parseColor(night() ? "#eeeeea" : "#111110"); }
    private int muted()   { return Color.parseColor(night() ? "#8f8f8a" : "#6f6f6a"); }
    private int onAccent(){ return Color.parseColor(night() ? "#1a0f07" : "#ffffff"); }

    private WebView web;
    private LinearLayout errorView;
    private TextView errorText;
    private boolean loadFailed = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        FrameLayout root = new FrameLayout(this);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setBackgroundColor(bg());

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return false; // keep every navigation inside the app
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap f) {
                loadFailed = false;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req != null && req.isForMainFrame()) {
                    loadFailed = true;
                    showError(String.valueOf(err.getDescription()));
                }
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (!loadFailed) hideError();
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        root.addView(buildErrorView(), new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        errorView.setVisibility(View.GONE);

        setContentView(root);

        if (state != null) web.restoreState(state);
        else load();

        if (getIntent() != null && ACTION_SETTINGS.equals(getIntent().getAction())) askForUrl();
    }

    private LinearLayout buildErrorView() {
        int pad = dp(24);

        errorView = new LinearLayout(this);
        errorView.setOrientation(LinearLayout.VERTICAL);
        errorView.setGravity(Gravity.CENTER);
        errorView.setPadding(pad, pad, pad, pad);
        errorView.setBackgroundColor(bg());
        errorView.setClickable(true);

        TextView title = new TextView(this);
        title.setText("Can't reach the assistant");
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        title.setTextColor(ink());
        title.setGravity(Gravity.CENTER);
        errorView.addView(title);

        errorText = new TextView(this);
        errorText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        errorText.setTextColor(muted());
        errorText.setGravity(Gravity.CENTER);
        errorText.setPadding(0, dp(12), 0, dp(24));
        errorView.addView(errorText);

        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setAllCaps(false);
        retry.setTextColor(onAccent());
        retry.setBackgroundColor(accent());
        retry.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { load(); }
        });
        errorView.addView(retry, new LinearLayout.LayoutParams(dp(220), dp(48)));

        Button change = new Button(this);
        change.setText("Change server address");
        change.setAllCaps(false);
        change.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { askForUrl(); }
        });
        LinearLayout.LayoutParams lp =
                new LinearLayout.LayoutParams(dp(220), dp(48));
        lp.topMargin = dp(12);
        errorView.addView(change, lp);

        return errorView;
    }

    private void showError(String detail) {
        errorText.setText(serverUrl() + "\n\n" + detail
                + "\n\nIs Ollama and the assistant running in Termux?");
        errorView.setVisibility(View.VISIBLE);
    }

    private void hideError() {
        errorView.setVisibility(View.GONE);
    }

    private String serverUrl() {
        SharedPreferences p = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return p.getString(KEY_URL, DEFAULT_URL);
    }

    private void load() {
        hideError();
        loadFailed = false;
        web.loadUrl(serverUrl());
    }

    private void askForUrl() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        input.setText(serverUrl());
        input.setSelection(input.getText().length());

        int pad = dp(20);
        FrameLayout wrap = new FrameLayout(this);
        wrap.setPadding(pad, pad / 2, pad, 0);
        wrap.addView(input);

        new AlertDialog.Builder(this)
                .setTitle("Server address")
                .setMessage("The phone's own assistant is http://127.0.0.1:8770 — "
                        + "or use your Mac's Tailscale address.")
                .setView(wrap)
                .setPositiveButton("Save", (d, which) -> {
                    String url = input.getText().toString().trim();
                    if (url.length() > 0) {
                        if (!url.startsWith("http://") && !url.startsWith("https://")) {
                            url = "http://" + url;
                        }
                        getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                                .edit().putString(KEY_URL, url).apply();
                        load();
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && ACTION_SETTINGS.equals(intent.getAction())) askForUrl();
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(0, 1, 0, "Reload");
        menu.add(0, 2, 1, "Server address");
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        if (item.getItemId() == 1) { load(); return true; }
        if (item.getItemId() == 2) { askForUrl(); return true; }
        return super.onOptionsItemSelected(item);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK
                && errorView.getVisibility() != View.VISIBLE
                && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    private int dp(int v) {
        return Math.round(getResources().getDisplayMetrics().density * v);
    }
}
