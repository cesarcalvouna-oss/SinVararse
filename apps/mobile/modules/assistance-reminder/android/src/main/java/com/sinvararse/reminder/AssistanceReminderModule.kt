package com.sinvararse.reminder

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

private const val CHANNEL = "active-assistance"
private const val NOTICE = 310

class AssistanceReminderModule : Module() {
  private var request: UUID? = null
  private var background = false

  override fun definition() = ModuleDefinition {
    Name("AssistanceReminder")
    Function("setRequest") { id: String? ->
      synchronized(this@AssistanceReminderModule) {
        request = id?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        render()
      }
    }
    OnActivityEntersBackground { changeVisibility(true) }
    OnActivityEntersForeground { changeVisibility(false) }
  }

  @Synchronized
  private fun changeVisibility(hidden: Boolean) {
    background = hidden
    render()
  }

  private fun render() {
    val context = appContext.reactContext ?: return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    val id = request
    if (!background || id == null) {
      manager.cancel(NOTICE)
      return
    }
    if (Build.VERSION.SDK_INT >= 33 &&
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    if (!manager.areNotificationsEnabled()) return
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    launch.action = Intent.ACTION_VIEW
    launch.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    launch.data = Uri.parse("sinvararse:///client/tracking/$id")
    val tap = PendingIntent.getActivity(context, NOTICE, launch,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val builder = if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "Auxilio en curso", NotificationManager.IMPORTANCE_LOW))
      Notification.Builder(context, CHANNEL).setTimeoutAfter(2 * 60 * 60 * 1000L)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context).setPriority(Notification.PRIORITY_LOW)
    }
    val notification = builder.setSmallIcon(R.drawable.ic_assistance)
      .setContentTitle("Auxilio en curso")
      .setContentText("Toca para volver al seguimiento en SinVararse.")
      .setVisibility(Notification.VISIBILITY_PRIVATE)
      .setOnlyAlertOnce(true)
      .setContentIntent(tap)
      .setAutoCancel(true)
      .build()
    try {
      manager.notify(NOTICE, notification)
    } catch (_: SecurityException) {
      // The permission can be revoked between the check and notify().
    }
  }
}
