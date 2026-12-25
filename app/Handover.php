<?php

namespace App;

use Carbon\CarbonImmutable;

/**
 * Until when a parcel has to be with the carrier (business rules, section 4.8): 2 working days, and after 4 the order is
 * cancelled. The day of the order does not count, and the last day counts until midnight in Vietnam.
 */
final readonly class Handover
{
    private const TIME_ZONE = 'Asia/Ho_Chi_Minh';

    /** Month and day of the public holidays that never move. Tết and Hùng Kings change every year and are not here yet. */
    private const HOLIDAYS = ['01-01', '04-30', '05-01', '09-02'];

    public CarbonImmutable $deadline;

    public CarbonImmutable $cancelledAfter;

    public function __construct(CarbonImmutable $placedAt)
    {
        $this->deadline = self::endOfWorkingDay($placedAt, 2);
        $this->cancelledAfter = self::endOfWorkingDay($placedAt, 4);
    }

    /** `soon` means that the last day has begun. */
    public function urgency(CarbonImmutable $now): string
    {
        return match (true) {
            $now > $this->cancelledAfter => 'cancelled',
            $now > $this->deadline => 'late',
            $now >= $this->deadline->startOfDay() => 'soon',
            default => 'on_time',
        };
    }

    private static function endOfWorkingDay(CarbonImmutable $from, int $days): CarbonImmutable
    {
        $day = $from->setTimezone(self::TIME_ZONE);
        while ($days > 0) {
            $day = $day->addDay();
            if ($day->isWeekday() && ! in_array($day->format('m-d'), self::HOLIDAYS, true)) {
                $days--;
            }
        }

        return $day->endOfDay();
    }
}
