<script setup lang="ts">
import type { CalendarEvent } from '../core/calendar'
import { formatDateTime } from '../core/datetime'

defineProps<{ events: CalendarEvent[] }>()
</script>

<template>
  <aside
    class="calendar"
    aria-labelledby="calendar-title"
  >
    <div class="section-heading">
      <h2 id="calendar-title">
        캘린더
      </h2>
      <span>{{ events.length }}건</span>
    </div>
    <p
      v-if="!events.length"
      class="empty-calendar"
    >
      등록된 일정이 없어요.
    </p>
    <ol
      v-else
      class="event-list"
    >
      <li
        v-for="event in events"
        :key="event.id"
        data-testid="calendar-item"
        :data-start="event.start"
        :data-end="event.end"
      >
        <h3>{{ event.title }}</h3>
        <p>{{ formatDateTime(event.start, event.allDay) }}</p>
        <p v-if="event.end !== event.start && !event.allDay">
          ~ {{ formatDateTime(event.end) }}
        </p>
      </li>
    </ol>
  </aside>
</template>
