package com.advacon.smartoperations

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import java.util.Calendar

object NotificationScheduler {

    const val CHANNEL_ID = "advacon_daily_operations_reminders"
    const val ACTION_TIMESHEET_REMINDER = "com.advacon.smartoperations.ACTION_TIMESHEET_REMINDER"
    const val ACTION_KPI_REMINDER = "com.advacon.smartoperations.ACTION_KPI_REMINDER"

    const val REQ_CODE_TIMESHEET = 830
    const val REQ_CODE_KPI = 1600

    const val NOTIF_ID_TIMESHEET = 20830
    const val NOTIF_ID_KPI = 21600

    const val URL_HOME = "https://operationscontrol.eu.cc"
    const val URL_TIMESHEET = "https://operationscontrol.eu.cc/hr"
    const val URL_KPI = "https://operationscontrol.eu.cc/kpi"

    const val EXTRA_TARGET_URL = "extra_target_url"

    fun ensureNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            val existing = nm.getNotificationChannel(CHANNEL_ID)
            if (existing != null) return

            val channel = NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.notif_channel_name),
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = context.getString(R.string.notif_channel_desc)
                enableLights(true)
                lightColor = Color.parseColor("#044885")
                enableVibration(true)
                vibrationPattern = longArrayOf(0L, 300L, 150L, 300L)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(channel)
        }
    }

    fun scheduleAllDailyReminders(context: Context) {
        ensureNotificationChannel(context)
        // 8:30 AM local time -> "Please Upload your Timesheet" (EN + AR)
        scheduleNextOccurrence(
            context = context,
            hourOfDay = 8,
            minute = 30,
            action = ACTION_TIMESHEET_REMINDER,
            requestCode = REQ_CODE_TIMESHEET,
            forceTomorrow = false
        )
        // 4:00 PM (16:00) local time -> "please upload your daily KPIs" (EN + AR)
        scheduleNextOccurrence(
            context = context,
            hourOfDay = 16,
            minute = 0,
            action = ACTION_KPI_REMINDER,
            requestCode = REQ_CODE_KPI,
            forceTomorrow = false
        )
    }

    fun scheduleNextOccurrence(
        context: Context,
        hourOfDay: Int,
        minute: Int,
        action: String,
        requestCode: Int,
        forceTomorrow: Boolean
    ) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return

        val now = System.currentTimeMillis()
        val calendar = Calendar.getInstance().apply {
            timeInMillis = now
            set(Calendar.HOUR_OF_DAY, hourOfDay)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }

        if (forceTomorrow || calendar.timeInMillis <= now + 1500L) {
            calendar.add(Calendar.DAY_OF_YEAR, 1)
        }

        val intent = Intent(context, ReminderReceiver::class.java).apply {
            this.action = action
        }

        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = PendingIntent.getBroadcast(context, requestCode, intent, flags)
        val triggerAt = calendar.timeInMillis

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerAt,
                        pendingIntent
                    )
                } else {
                    alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        triggerAt,
                        pendingIntent
                    )
                }
            } else {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAt,
                    pendingIntent
                )
            }
        } catch (_: SecurityException) {
            alarmManager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                triggerAt,
                pendingIntent
            )
        }
    }
}
