package com.advacon.smartoperations

import android.Manifest
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

class ReminderReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return

        val isKpi = action == NotificationScheduler.ACTION_KPI_REMINDER
        if (isKpi) {
            NotificationScheduler.scheduleNextOccurrence(
                context = context,
                hourOfDay = 16,
                minute = 0,
                action = NotificationScheduler.ACTION_KPI_REMINDER,
                requestCode = NotificationScheduler.REQ_CODE_KPI,
                forceTomorrow = true
            )
        } else {
            NotificationScheduler.scheduleNextOccurrence(
                context = context,
                hourOfDay = 8,
                minute = 30,
                action = NotificationScheduler.ACTION_TIMESHEET_REMINDER,
                requestCode = NotificationScheduler.REQ_CODE_TIMESHEET,
                forceTomorrow = true
            )
        }

        NotificationScheduler.ensureNotificationChannel(context)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val targetUrl = if (isKpi) {
            NotificationScheduler.URL_KPI
        } else {
            NotificationScheduler.URL_TIMESHEET
        }

        val notifId = if (isKpi) {
            NotificationScheduler.NOTIF_ID_KPI
        } else {
            NotificationScheduler.NOTIF_ID_TIMESHEET
        }

        val title = if (isKpi) {
            context.getString(R.string.notif_kpi_title)
        } else {
            context.getString(R.string.notif_timesheet_title)
        }

        val body = if (isKpi) {
            context.getString(R.string.notif_kpi_body)
        } else {
            context.getString(R.string.notif_timesheet_body)
        }

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(NotificationScheduler.EXTRA_TARGET_URL, targetUrl)
        }

        val contentPendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = BitmapFactory.decodeResource(
            context.resources,
            R.drawable.advacon_smart_logo
        )

        val defaultSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        val notification = NotificationCompat.Builder(context, NotificationScheduler.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_advacon)
            .setLargeIcon(largeIcon)
            .setColor(Color.parseColor("#044885"))
            .setContentTitle(title)
            .setContentText(body.lineSequence().firstOrNull() ?: body)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(title)
                    .bigText(body)
            )
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(defaultSound)
            .setVibrate(longArrayOf(0L, 300L, 150L, 300L))
            .setAutoCancel(true)
            .setContentIntent(contentPendingIntent)
            .build()

        try {
            NotificationManagerCompat.from(context).notify(notifId, notification)
        } catch (_: SecurityException) {
            // Ignored if revoked at OS level
        }
    }
}
